// The setup stub's build: Tauri's context (config, capabilities, the UI in
// ../dist-ui) and the exe's resources.
//
// The manifest is Tauri's default (Common Controls 6, which the folder picker
// needs) plus `asInvoker`: the setup always starts without administrator
// rights, whatever its file name ("…Setup…" would otherwise trip Windows'
// installer detection on 32-bit), and Windows 10's supportedOS entry.

const MANIFEST: &str = r#"<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <dependency>
    <dependentAssembly>
      <assemblyIdentity
        type="win32"
        name="Microsoft.Windows.Common-Controls"
        version="6.0.0.0"
        processorArchitecture="*"
        publicKeyToken="6595b64144ccf1df"
        language="*"
      />
    </dependentAssembly>
  </dependency>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
      <requestedPrivileges>
        <requestedExecutionLevel level="asInvoker" uiAccess="false" />
      </requestedPrivileges>
    </security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}" />
    </application>
  </compatibility>
</assembly>
"#;

fn main() {
    // The exe's own imports are looked up in System32 only, never beside the
    // exe (a Downloads folder may hold a planted DLL of the same name).
    println!("cargo:rustc-link-arg-bins=/DEPENDENTLOADFLAG:0x800");
    let windows = tauri_build::WindowsAttributes::new().app_manifest(MANIFEST);
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
        .expect("tauri build step");
}
