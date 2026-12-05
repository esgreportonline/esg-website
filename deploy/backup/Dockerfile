FROM postgres:18
RUN apt-get update \
    && apt-get install -y --no-install-recommends rclone curl openssl ca-certificates tzdata \
    && rm -rf /var/lib/apt/lists/*
COPY scripts/ /scripts/
RUN chmod +x /scripts/*.sh
ENTRYPOINT []
CMD ["/scripts/loop.sh"]
