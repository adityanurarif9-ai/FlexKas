# Phase 4 owner actions

1. Complete Coolify login in the browser handoff over the SSH tunnel at `http://127.0.0.1:18000`, if prompted. Do not send the password/private key in chat.
2. Acknowledge that staging shares this 2-vCPU/4-GiB VPS with Coolify and existing FlexBox workloads. Compose has resource limits, but builds still use host resources.
3. Provide/assign a non-production HTTPS staging origin in Coolify, or use an approved generated staging URL. Do not use `flexkas.flexbox.web.id` for this environment.
4. Populate the required secrets in Coolify's secret store. Leave recovery delivery, VAPID, and scheduler secrets unset until staging validation is planned.
5. Decide separately whether to schedule a global Traefik update. Coolify reports an update available for the running `3.7.19` proxy; do not restart/update the proxy as part of this staging setup without a maintenance decision.
