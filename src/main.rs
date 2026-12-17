mod nem_da;

use std::net::SocketAddr;
use std::sync::Arc;

use axum::Router;
use axum::response::Redirect;
use axum::routing::{get, post};
use tower_http::compression::CompressionLayer;
use tower_http::compression::predicate::{NotForContentType, Predicate, SizeAbove};
use tower_http::cors::CorsLayer;
use tower_http::services::ServeDir;
use tracing_subscriber::EnvFilter;

#[derive(Clone)]
pub struct AppState {
    pub nem_rooms: Arc<nem_da::NemRoomManager>,
}

async fn health() -> &'static str {
    "ok"
}

fn build_router(static_dir: &str) -> Router {
    let state = AppState {
        nem_rooms: Arc::new(nem_da::NemRoomManager::new()),
    };

    let compress_when = SizeAbove::default()
        .and(NotForContentType::GRPC)
        .and(NotForContentType::IMAGES);

    Router::new()
        .route("/", get(nem_da::nem_da_shell))
        .route("/nemda", get(|| async { Redirect::permanent("/") }))
        .route("/nemda/", get(|| async { Redirect::permanent("/") }))
        .route("/health", get(health))
        .route("/nemda/rooms", get(nem_da::list_rooms))
        .route("/nemda/room/create", post(nem_da::room_create))
        .route("/nemda/room/join", post(nem_da::room_join))
        .route("/nemda/room/slot", post(nem_da::room_switch_slot))
        .route("/nemda/room/start", post(nem_da::room_start))
        .route("/nemda/room/wait", post(nem_da::room_back_to_wait))
        .route("/nemda/room/leave", post(nem_da::room_leave))
        .route("/nemda/events", get(nem_da::room_events))
        .route("/nemda/action/move", post(nem_da::action_move))
        .route("/nemda/action/throw", post(nem_da::action_throw))
        .route("/nemda/action/heal", post(nem_da::action_heal))
        .route("/nemda/action/rematch", post(nem_da::action_rematch))
        .route("/nemda/action/emote", post(nem_da::action_emote))
        .nest_service("/static", ServeDir::new(static_dir))
        .layer(
            CompressionLayer::new()
                .br(true)
                .gzip(true)
                .compress_when(compress_when),
        )
        .layer(CorsLayer::permissive())
        .with_state(state)
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(3001);
    let static_dir = std::env::var("STATIC_DIR").unwrap_or_else(|_| "static".to_string());

    let app = build_router(&static_dir);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!("Ghet Nhau Nem Da server listening on http://{addr}");

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}
