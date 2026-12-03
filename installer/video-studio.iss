; Video Studio - Windows installer (Inno Setup 6). Built by scripts/build-installer.ps1.
; Installs the studio for the current user (no admin rights) and offers to finish setup (tools, voice, models, editor).
#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif
#ifndef StageDir
  #define StageDir "..\dist\stage"
#endif

[Setup]
AppId={{6B0A3F4E-5C0B-4D8E-9A57-3F2D7C1E4A10}
AppName=Video Studio
AppVersion={#AppVersion}
AppPublisher=Video Studio
DefaultDirName={localappdata}\VideoStudio
DefaultGroupName=Video Studio
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
OutputDir=..\dist
OutputBaseFilename=VideoStudio-Setup-{#AppVersion}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
SetupIconFile=..\studio\ui\public\xflow.ico
UninstallDisplayIcon={app}\studio\ui\public\xflow.ico
UninstallDisplayName=Video Studio
ArchitecturesInstallIn64BitMode=x64compatible
; a short folder: Windows path limits break Remotion and Python in deep folders
DisableDirPage=auto

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a Desktop shortcut"; GroupDescription: "Shortcuts:"

[Files]
Source: "{#StageDir}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Video Studio"; Filename: "{app}\Start Studio.bat"; WorkingDir: "{app}"; IconFilename: "{app}\studio\ui\public\xflow.ico"; Comment: "Make videos with Video Studio"
Name: "{autodesktop}\Video Studio"; Filename: "{app}\Start Studio.bat"; WorkingDir: "{app}"; IconFilename: "{app}\studio\ui\public\xflow.ico"; Tasks: desktopicon

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\install.ps1"""; WorkingDir: "{app}"; Description: "Finish setup now (installs tools and downloads about 700 MB; needs internet)"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
; things the setup step creates after installation. Your videos (the jobs folder) are never deleted.
Type: filesandordirs; Name: "{app}\tools"
Type: filesandordirs; Name: "{app}\video-projects\remotion-studio\node_modules"

[Messages]
FinishedLabel=Video Studio is installed.%n%nThe next step downloads the video, voice and image engines and the xFlow timeline editor (about 700 MB, one time) and asks you to sign in to your Claude account. Leave "Finish setup now" ticked unless you are offline.
