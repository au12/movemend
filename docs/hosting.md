# Hosting

Movemend is a set of static files in a small nginx container. It stores nothing, so there is nothing to back up.

| | |
|---|---|
| Port | 2824 |
| Data folder | None |
| User | Not root (nginx's own, uid 101) |
| Health check | `/healthz` |
| Image | `ghcr.io/au12/movemend`, amd64 and arm64: `latest`, `X.Y.Z`, `X.Y`, `X` |

`TZ` in the Unraid template only sets the time in the container's log.

## Reverse proxy

In Nginx Proxy Manager, add a proxy host that points at the server on port 2824 with scheme `http`. No WebSockets and no custom settings are needed. It has no sign-in; anyone who can reach the address can use it, and there is nothing private in it.

## Offline and Home Screen

Over https, the app installs from the browser's menu and works offline after the first visit. Browsers don't allow either on a plain `http://` address, except on the same computer.

## Without Docker

```
npm ci && npm run build
```

Serve the `dist` folder from any web server, in a subfolder if you like.
