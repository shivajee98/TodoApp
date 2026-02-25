use std::fs;
use std::path::PathBuf;
use dirs;

fn get_data_dir() -> PathBuf {
    let mut path = dirs::home_dir().expect("Could not find home directory");
    path.push(".todoapp");
    if !path.exists() {
        fs::create_dir_all(&path).expect("Could not create data directory");
    }
    path
}

#[tauri::command]
pub fn save_data(data: String) -> Result<(), String> {
    let mut path = get_data_dir();
    path.push("user_data.json");
    fs::write(path, data).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn load_data() -> Result<String, String> {
    let mut path = get_data_dir();
    path.push("user_data.json");
    if !path.exists() {
        return Ok("".to_string());
    }
    fs::read_to_string(path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_pfp(base64_data: String, filename: String) -> Result<String, String> {
    let mut path = get_data_dir();
    path.push("assets");
    if !path.exists() {
        fs::create_dir_all(&path).expect("Could not create assets directory");
    }
    path.push(&filename);
    
    // Convert base64 to bytes if it's a data URL
    let data_to_write = if base64_data.contains(",") {
        let parts: Vec<&str> = base64_data.split(",").collect();
        parts[1]
    } else {
        &base64_data
    };
    
    use base64::{Engine as _, engine::general_purpose};
    let bytes = general_purpose::STANDARD
        .decode(data_to_write)
        .map_err(|e| e.to_string())?;
        
    fs::write(&path, bytes).map_err(|e| e.to_string())?;
    
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn load_pfp(filename: String) -> Result<String, String> {
    let mut path = get_data_dir();
    path.push("assets");
    path.push(&filename);
    
    if !path.exists() {
        return Err("File not found".to_string());
    }
    
    let bytes = fs::read(&path).map_err(|e| e.to_string())?;
    
    use base64::{Engine as _, engine::general_purpose};
    let base64 = general_purpose::STANDARD.encode(bytes);
    
    Ok(base64)
}
