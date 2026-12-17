# Stage 1: Build standalone Rust server
FROM rust:1-slim-bookworm AS builder
WORKDIR /app

# Cache dependency compilation layer first
COPY Cargo.toml Cargo.lock* build.rs ./
COPY templates ./templates
COPY src ./src
RUN cargo build --release

# Stage 2: Minimal runtime image (~35 MB)
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=builder /app/target/release/ghet-nhau-nem-da /app/ghet-nhau-nem-da
COPY static /app/static

ENV PORT=3001
ENV STATIC_DIR=/app/static
ENV RUST_LOG=info

EXPOSE 3001
CMD ["/app/ghet-nhau-nem-da"]
