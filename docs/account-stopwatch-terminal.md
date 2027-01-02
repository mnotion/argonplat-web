# Account-owned stopwatch terminal

## Source of truth

`public.coolanas_account_stopwatches` contains one row per authenticated account. The primary key is `user_id`. The existing row remains the single source of truth for elapsed time and running state.

The Dashboard and Android app use these device-aware RPCs:

- `coolanas_account_stopwatch_state()` reads the timer and the active controller.
- `coolanas_timer_register_device(p_device_id, p_platform, p_push_token)` registers a browser or Android installation.
- `coolanas_account_stopwatch_claim_legacy_host(p_device_id, p_platform)` lets the first authenticated device claim an already-running pre-migration timer whose controller is unknown. The row lock ensures only one device can claim it.
- `coolanas_account_stopwatch_command(p_action, p_device_id, p_platform, p_operation_id, p_action_at, p_subject)` serialises Start, Pause, and Reset commands.
- `coolanas_account_stopwatch_heartbeat(p_device_id, p_platform)` refreshes the active controller's last-seen timestamp.

The supported platform values are `web` and `android`. Device identifiers are installation-scoped random UUIDs, not account IDs or secrets.

## Ownership

While the stopwatch is running, `controller_device_id` and `controller_platform` identify the device responsible for keeping the session alive. `controller_last_seen_at` is refreshed by an authenticated heartbeat. The database reports `controller_disconnected = true` when the last heartbeat is older than 60 seconds.

A device that merely reads the timer does not become its controller. A successful Start claims ownership; a subsequent accepted Start/Pause/Reset command may transfer control to the device that issued it. Pause and Reset clear the active controller. Reset also clears the active session ID, without deleting analytics history.

`controller_epoch` increments on controller transitions. `active_session_id` identifies one continuous stopwatch session; Resume continues the paused session, while Reset ends it.

## Command journal and retry safety

`public.coolanas_timer_commands` stores one record per `(user_id, operation_id)`. Clients generate the operation UUID before attempting a command and retain the same UUID when retrying it. This makes repeated uploads idempotent.

Each command carries its original timestamp. The server serialises commands by locking the user's stopwatch row and rejects commands that are older than the row's current update. Old/offline commands are replayed in original order with their original operation IDs and timestamps.

The command and device tables have RLS enabled and no direct table privileges for client roles. Clients must use the authenticated RPCs; the functions verify `auth.uid()` and operate only on that account.

## Analytics

The timer terminal stores shared stopwatch state; it is not itself the analytics ledger. Clients checkpoint elapsed segments locally and use the existing `analytics_sync` path to upload the segment records. Segment event IDs must remain stable across retries. For a session controlled by another device, a follower must not add its own overlapping analytics interval. When the controlling web client sees a remote Pause/Reset, it checkpoints its final unrecorded tail through the action timestamp.

Offline mobile segments are retained in the app's local queue and uploaded after reconnection. They preserve the original start/end timestamps, subject, timezone, and offline marker.

## Realtime readers

Subscribe to `postgres_changes` on `public.coolanas_account_stopwatches`, filtered to `user_id=eq.<auth.uid()>`. On a matching event, call `coolanas_account_stopwatch_state()` again to get a fresh `server_now` and current controller metadata. Clients also poll as a fallback when Realtime is interrupted.

Do not query the retired `coolanas_guild_stopwatch` singleton or subscribe without the per-user filter.

## Offline and notifications

The controlling device continues to time locally while disconnected. A follower does not pause, reset, or independently checkpoint a remote-owned session while offline. When the host reconnects, it replays its timestamped commands and analytics queue.

The Android timer foreground service polls the shared state while it is active and can show a local notification if the website controller has become stale. This is not a push notification: guaranteed notification delivery when the Android app/service has never been started requires Firebase Cloud Messaging configuration and server credentials, which are not part of this repository migration.
