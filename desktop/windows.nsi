Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\HabitHub"
!define MUI_ICON "stage\brand.ico"
!define MUI_UNICON "stage\brand.ico"
Name "HabitHub Pulse"
OutFile "dist\HabitHub-Windows-x64-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\HabitHub"
RequestExecutionLevel user
SetCompressor /FINAL zlib
VIProductVersion "0.2.0.0"
VIAddVersionKey "ProductName" "HabitHub Pulse"
VIAddVersionKey "FileVersion" "0.2.0"
VIAddVersionKey "FileDescription" "HabitHub Pulse"
VIAddVersionKey "LegalCopyright" "HabitHub contributors • MIT"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Este pacote requer Windows de 64 bits."
    Abort
  ${EndIf}
FunctionEnd

Section "HabitHub"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "dist\HabitHub-win32-x64\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\HabitHub.lnk" "$INSTDIR\HabitHub.exe"
  CreateShortcut "$DESKTOP\HabitHub.lnk" "$INSTDIR\HabitHub.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "HabitHub Pulse"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "0.2.0"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\HabitHub.exe"
  WriteRegStr HKCU "${KEY}" "Publisher" "HabitHub"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\HabitHub.lnk"
  Delete "$DESKTOP\HabitHub.lnk"
  !include "dist\remove-files.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
