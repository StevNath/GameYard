use reqwest::Client;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SteamGridDBGame {
    pub id: u32,
    pub name: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ArtworkData {
    pub id: u32,
    pub score: i32,
    pub url: String,
    pub thumb: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ArtworkResponse {
    pub success: bool,
    pub data: Vec<ArtworkData>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchResponse {
    pub success: bool,
    pub data: Vec<SteamGridDBGame>,
}

pub struct SteamGridDBClient {
    client: Client,
    api_key: String,
    base_url: String,
}

impl SteamGridDBClient {
    pub fn new(api_key: String) -> Self {
        Self {
            client: Client::new(),
            api_key,
            base_url: "https://www.steamgriddb.com/api/v2".to_string(),
        }
    }

    pub async fn search_game(&self, name: &str) -> Result<Option<SteamGridDBGame>, String> {
        let url = format!("{}/search/autocomplete/{}", self.base_url, name);

        let response = self
            .client
            .get(&url)
            .header("Authorization", format!("Bearer {}", self.api_key))
            .send()
            .await
            .map_err(|e| e.to_string())?;

        match response.json::<SearchResponse>().await {
            Ok(resp) if resp.success => Ok(resp.data.into_iter().next()),
            Ok(_) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub async fn get_artwork(
        &self,
        kind: &str,
        game_id: u32,
        limit: u32,
    ) -> Result<Vec<ArtworkData>, String> {
        let url = format!(
            "{}/{}/game/{}?limit={}",
            self.base_url, kind, game_id, limit
        );

        let response = self
            .client
            .get(&url)
            .header("Authorization", format!("Bearer {}", self.api_key))
            .send()
            .await
            .map_err(|e| e.to_string())?;

        match response.json::<ArtworkResponse>().await {
            Ok(resp) if resp.success => Ok(resp.data),
            Ok(_) => Ok(Vec::new()),
            Err(e) => Err(e.to_string()),
        }
    }
}
