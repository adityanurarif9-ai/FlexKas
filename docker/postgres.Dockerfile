# PostgreSQL 18 with the FlexKas role-provisioning script baked into the image.
#
# The script MUST live inside the image. A compose bind mount of
# ./docker/postgres-init/... is not portable: Coolify runs `docker compose`
# with --project-directory pointed at its own app directory, so a relative host
# path that does not exist there is created as an empty *directory* and the
# entrypoint then fails with "could not read from input file: Is a directory".
FROM postgres:18.7-bookworm

COPY docker/postgres-init/01-flexkas-roles.sql /docker-entrypoint-initdb.d/01-flexkas-roles.sql