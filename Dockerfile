# Optional self-hosted GeoTrace: the built static site in nginx, running as a non-root user on port 8080.
#   BASE_PATH=/ npm run build && docker build -t geotrace . && docker run --rm -p 8080:8080 geotrace
# For a sub-path, build with that BASE_PATH and pass the same value: docker build --build-arg BASE_PATH=/GeoTrace-AI/ .
# Base image: nginx-unprivileged from GitHub's registry (the Docker Hub copy was found stale), pinned by digest.
FROM ghcr.io/nginx/nginx-unprivileged:alpine@sha256:49e1d0154e09907c0042c8ac6c48b760c3f1a36d0859bbe29be7738134d794b8

ARG BASE_PATH=/
USER root
RUN apk upgrade --no-cache
USER 101

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html${BASE_PATH}

ENV BASE_PATH=${BASE_PATH}
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null "http://127.0.0.1:8080${BASE_PATH}" || exit 1
