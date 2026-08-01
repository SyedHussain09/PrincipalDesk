#[tauri::command]
fn runtime_context() -> serde_json::Value {
    serde_json::json!({
        "shell": "tauri",
        "version": env!("CARGO_PKG_VERSION"),
        "offline_scope": ["attendance_capture"],
        "restricted_online_operations": ["payroll", "policy_activation", "role_changes"]
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![runtime_context])
        .run(tauri::generate_context!())
        .expect("failed to run PrincipalDesk");
}
