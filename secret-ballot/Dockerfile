FROM docker.io/library/debian:sid-slim@sha256:221cb1673dc474811ff69c5d40750ad1c7043b45df553072709a58328b6a156e
RUN sed -i 's|^URIs: http://deb.debian.org/debian$|URIs: http://snapshot.debian.org/archive/debian/20261201T000000Z|; /^Types: deb$/a Check-Valid-Until: no' /etc/apt/sources.list.d/debian.sources \
 && apt-get update \
 && apt-get install -y --no-install-recommends belenios-tool=3.4.0+dfsg-1 python3 gunicorn \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY round.py booth.html ballot.js ballot.css questions.json example.py test_round.py ./
RUN mkdir /round && chown 65532:65532 /round
USER 65532:65532
ENV PYTHONDONTWRITEBYTECODE=1 ORTAKSES_ROUND_DIR=/round
CMD ["gunicorn", "--bind", "0.0.0.0:8080", "--workers", "2", "--worker-tmp-dir", "/tmp", "--error-logfile", "/dev/null", "round:application"]
