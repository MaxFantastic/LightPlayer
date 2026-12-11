; LightPlayer Inno Setup 6 Installer Script (Light Suite Standard)

#define MyAppName "LightPlayer"
#define MyAppDisplayName "LightPlayer"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "MaxFantastic"
#define MyAppURL "https://github.com/MaxFantastic/LightPlayer"
#define MyAppExeName "LightPlayer.exe"

[Setup]
AppId={{8F9B3C4E-6D21-4A7E-9B10-4D3E2A1C7F88}
AppName={#MyAppDisplayName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppDisplayName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppURL}/releases
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.19041
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
DefaultDirName={localappdata}\Programs\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
AllowNoIcons=yes
WizardStyle=modern
SetupIconFile=..\assets\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppDisplayName} {#MyAppVersion}
CloseApplications=yes
RestartApplications=no
Compression=lzma2/max
SolidCompression=yes
OutputDir=..\release
OutputBaseFilename=LightPlayer-{#MyAppVersion}-win-x64-Setup
VersionInfoVersion={#MyAppVersion}.0
VersionInfoProductName={#MyAppName}
VersionInfoDescription={#MyAppDisplayName} Windows 11 x64 安装程序

[Languages]
Name: "chinesesimp"; MessagesFile: "compiler:Default.isl"

[Messages]
SetupWindowTitle=安装 - {#MyAppDisplayName} {#MyAppVersion}
WelcomeLabel1=欢迎使用 {#MyAppDisplayName} 安装向导
WelcomeLabel2=这将在您的计算机上安装 {#MyAppDisplayName} {#MyAppVersion}（Light Suite 家族桌面音视频播放器）。%n%n安装程序将应用安装到当前用户目录，支持常见本地音频/视频与字幕/歌词关联。
FinishedHeadingLabel=已完成 {#MyAppDisplayName} 安装
FinishedLabelNoIcons=安装程序已将 {#MyAppDisplayName} 安装在您的计算机上。
FinishedLabel=安装程序已将 {#MyAppDisplayName} 安装在您的计算机上。您可以通过快捷方式启动程序。
ClickFinish=单击“完成”退出安装向导。

[CustomMessages]
chinesesimp.AdditionalIcons=附加快捷方式:
chinesesimp.CreateDesktopIcon=创建桌面快捷方式(&D)
chinesesimp.AssociateTask=为常见音视频格式注册“使用 LightPlayer 打开”（MP3 / FLAC / WAV / M4A / MP4 / MKV / WebM）
chinesesimp.FileIntegrationGroup=Windows 文件关联:
chinesesimp.LaunchProgram=立即运行 {#MyAppDisplayName}

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "associate"; Description: "{cm:AssociateTask}"; GroupDescription: "{cm:FileIntegrationGroup}"

[Files]
Source: "..\release\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#MyAppDisplayName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppDisplayName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Registry]
; Register LightPlayer under HKCU Applications for "Open with" menu cleanly
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}"; ValueType: string; ValueName: "FriendlyAppName"; ValueData: "{#MyAppName}"; Flags: uninsdeletekey; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\DefaultIcon"; ValueType: string; ValueData: """{app}\{#MyAppExeName}"",0"; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\shell\open\command"; ValueType: string; ValueData: """{app}\{#MyAppExeName}"" ""%1"""; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".mp3"; ValueData: ""; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".flac"; ValueData: ""; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".wav"; ValueData: ""; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".m4a"; ValueData: ""; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".ogg"; ValueData: ""; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".mp4"; ValueData: ""; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".mkv"; ValueData: ""; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".webm"; ValueData: ""; Tasks: associate
Root: HKCU; Subkey: "Software\Classes\Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".mov"; ValueData: ""; Tasks: associate

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram}"; Flags: nowait postinstall skipifsilent
