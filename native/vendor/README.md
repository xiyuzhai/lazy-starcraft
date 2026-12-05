# bevy_winit 0.18.1

Vendored unchanged from the installed crates.io release except for the macOS
event-loop builder in `src/lib.rs`: `with_activate_ignoring_other_apps(false)`.
Upstream 0.18.1 does not expose this builder hook through `WinitPlugin`.

`Window.focused = false` controls the window; it does not suppress winit's
separate application activation. Both settings are needed. The launcher also
uses `open -g`; visual fixtures create hidden, unfocused windows. No system
settings, permission grants, or focus-restoration hacks are used.

Original MIT and Apache licenses are retained. Reassess this patch when
upgrading Bevy; remove the vendored copy once the hook is exposed upstream.
