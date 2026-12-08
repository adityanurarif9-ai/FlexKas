# Phase 4 owner actions

1. Complete Coolify dashboard login in the browser handed off by Codex over the SSH tunnel at `http://127.0.0.1:18000`. Do not send the password/private key in chat.
2. Review why Coolify currently labels server `localhost` as `Attention required`; host metadata showed no unreachable count or validation log, but that alone does not clear the dashboard status.
3. Confirm the staging workload may share this 2-vCPU/4-GiB VPS with Coolify and the existing FlexBox workloads. The proposed Compose file has explicit memory/CPU limits, but builds still use host resources.
4. Provide/assign a non-production HTTPS staging origin in Coolify, or use an approved generated staging URL. Do not use `flexkas.flexbox.web.id` for this environment.
5. Populate the required secrets in Coolify's secret store. Leave recovery delivery, VAPID, and scheduler secrets unset until staging validation is planned.
