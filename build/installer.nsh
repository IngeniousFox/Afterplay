; Afterplay's hooks into electron-builder's NSIS installer and uninstaller.
; electron-builder includes this file (build/installer.nsh) before its own
; templates; makensis runs with -WX, so every warning is a build error.
;
; INS-H3 - customCheckAppRunning replaces the default "is it running?" step,
; which showed its prompt BEHIND Afterplay's window and then killed the app:
;   1. If Afterplay.exe from this install folder is running, launch it with
;      --afterplay-quit-for-update (installer) or --afterplay-quit
;      (uninstaller). That second copy hands the request to the running app
;      and exits; the running app quits cleanly (src/main/lifecycle/quitRequest.ts).
;   2. Wait up to 15 s for every Afterplay.exe to be gone.
;   3. Only if it is still there: the usual prompt, now on top and focused,
;      then the usual kill-and-retry.
; An update started by Afterplay itself (--updated) skips step 1 (the app is
; already quitting) and never prompts, like the default.
;
; INS-H4 - customUnInit asks about the library; customUnInstall removes what
; the app wrote outside its install folder. Neither runs its removals on an
; update (the old uninstaller runs with --updated then).

!macro customCheckAppRunning
  ; The default macro declares $pid only when this hook is absent;
  ; KILL_PROCESS uses it to spare the installer's own process, which is never
  ; Afterplay.exe, so 0 excludes nothing.
  Var /GLOBAL pid
  StrCpy $pid 0
  !insertmacro IS_POWERSHELL_AVAILABLE

  !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
  ${if} $R0 == 0
    ${ifNot} ${isUpdated}
      DetailPrint "Asking ${PRODUCT_NAME} to close..."
      !ifdef BUILD_UNINSTALLER
        Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --afterplay-quit'
      !else
        Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --afterplay-quit-for-update'
      !endif
    ${endIf}

    ; Up to 15 s: the app's own orderly quit is capped at 10 s.
    StrCpy $R1 0
    afterplay_wait:
      Sleep 500
      IntOp $R1 $R1 + 1
      !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
      ${if} $R0 == 0
      ${andIf} $R1 < 30
        Goto afterplay_wait
      ${endIf}

    ${if} $R0 == 0
      ${ifNot} ${isUpdated}
        MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST|MB_SETFOREGROUND "$(appRunning)" /SD IDOK IDOK afterplay_stop
        Quit
      ${endIf}

      afterplay_stop:
      DetailPrint "$(appClosing)"
      !insertmacro KILL_PROCESS "${APP_EXECUTABLE_FILENAME}" 0
      Sleep 300

      StrCpy $R1 0
      afterplay_kill:
        IntOp $R1 $R1 + 1
        !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
        ${if} $R0 == 0
          Sleep 1000
          !insertmacro KILL_PROCESS "${APP_EXECUTABLE_FILENAME}" 1
          !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
          ${if} $R0 == 0
            DetailPrint `Waiting for "${PRODUCT_NAME}" to close.`
            Sleep 2000
            ${if} $R1 > 1
              MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST|MB_SETFOREGROUND "$(appCannotBeClosed)" /SD IDCANCEL IDRETRY afterplay_kill
              Quit
            ${endIf}
            Goto afterplay_kill
          ${endIf}
        ${endIf}
    ${endIf}
  ${endIf}
!macroend

!macro customUnInit
  ; INS-H4: the library is never deleted silently. Asked only when a person
  ; is uninstalling: not with /S, not when an update runs this uninstaller.
  ; The one-click uninstaller has no page to hold a checkbox, so this is a
  ; question whose default answer (Enter, Esc closes as Cancel) keeps
  ; everything. Without /SD the box shows even though the one-click
  ; uninstaller has switched itself to silent by now.
  Var /GLOBAL afterplayDeleteData
  StrCpy $afterplayDeleteData "0"
  StrCpy $R2 "ask"
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/S" $R1
  ${ifNot} ${Errors}
    StrCpy $R2 "keep"
  ${endIf}
  ${if} ${isUpdated}
    StrCpy $R2 "keep"
  ${endIf}
  ${if} $R2 == "ask"
    ; The data folder: app.setName('Afterplay') in src/main/bootstrap/preReady.ts.
    MessageBox MB_YESNOCANCEL|MB_ICONQUESTION|MB_DEFBUTTON2|MB_TOPMOST|MB_SETFOREGROUND \
      "Your library, sessions and settings are kept in:$\r$\n$APPDATA\Afterplay$\r$\n$\r$\nIf you install Afterplay again, it opens them as they were.$\r$\n$\r$\nAlso delete your library and settings? This can't be undone.$\r$\n$\r$\nYes: uninstall and delete them.$\r$\nNo: uninstall and keep them.$\r$\nCancel: don't uninstall." \
      IDYES afterplay_delete_data IDNO afterplay_keep_data
    Quit
    afterplay_delete_data:
      StrCpy $afterplayDeleteData "1"
    afterplay_keep_data:
  ${endIf}
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    ; INS-H4: "Start with Windows". app.setLoginItemSettings names the value
    ; after the AppUserModelId (com.afterplay.app, appId in electron-builder.yml)
    ; and Windows keeps its on/off state under StartupApproved.
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${APP_ID}"
    ; INS-H4: the installer's own copy for differential updates (~160 MB),
    ; electron-builder's updaterCacheDirName: "<name in lower case>-updater".
    RMDir /r "$LOCALAPPDATA\afterplay-updater"
    ${if} $afterplayDeleteData == "1"
      RMDir /r "$APPDATA\Afterplay"
    ${endIf}
  ${endIf}
!macroend
