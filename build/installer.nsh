; Afterplay's hooks into electron-builder's NSIS installer and uninstaller.
; electron-builder includes this file (build/installer.nsh) before its own
; templates; makensis runs with -WX, so every warning is a build error.
;
; CLOSING A RUNNING AFTERPLAY (INS-H3, V17-1)
;
; electron-builder's default asks «Afterplay is running…» and then kills it.
; The first version of this file asked the app to quit instead, but measured
; on a test machine the question came 42-48 s after launching the installer,
; behind the app's window once in three, and never with the keyboard focus.
; The 45 s were this file's own doing: every "is it still running?" during
; the 15 s wait started PowerShell (about a second each in that machine), and
; the polite request was sent to builds that do not understand it, whose
; second instance simply brought the app's window to the front.
;
; Now:
;   - Running processes are looked up with tasklist (a fraction of a second),
;     never PowerShell.
;   - The installer does it in customInit, in its first second: before its own
;     window, while it still has the foreground the person gave it.
;   - Only an installed build that understands --afterplay-quit-for-update
;     (2.0.0-playtest.17 and later, 2.0.0 and later; read from DisplayVersion
;     in the uninstall key) is asked to quit, and waited for.
;   - An older build (every 1.x, the 2.0 playtests up to .16) is closed at
;     once, without a question. Nothing durable is lost: the library is a
;     SQLite database with a write-ahead log, a timed session is in it with
;     its last heartbeat (every ~5 s), and when the new version starts it
;     closes that session at its last heartbeat or, for a 2.0 build whose game
;     is still running, carries on with the same session (watcher.ts,
;     reconcileOpenSessions). A 1.x library is imported with its open
;     sessions ended at their last heartbeat (importer/build.ts).
;   - Only if the app cannot be killed (it runs elevated, say) is there a
;     question: «Retry / Cancel», on top and with the focus.
; An update started by Afterplay itself (--updated) sends no request: the app
; is already quitting. It is only waited for, and then killed if it hangs.
;
; THE UNINSTALLER (INS-H4, V17-2)
;
; electron-builder's one-click uninstaller asks «Are you sure…?» and then
; runs the "is it running?" step, which closed the app BEFORE our question
; about the library: Cancel there left the app closed. Our question is now
; the first thing that step does, so Cancel leaves everything as it was, and
; it is written in the same language as electron-builder's question
; (Spanish or English, by the installer's language; English otherwise).
; Its removals never run on an update (the old uninstaller runs with
; --updated then).

; ── HELPERS ──────────────────────────────────────────────────────────────────
; $R0-$R5 only: electron-builder's ${isUpdated} test overwrites $R9.

; _RETURN = 0 when an Afterplay.exe of this Windows user is running.
!macro afterplayFindApp _RETURN
  nsExec::Exec `"$SYSDIR\cmd.exe" /C tasklist /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${APP_EXECUTABLE_FILENAME}\""`
  Pop ${_RETURN}
!macroend

; Waits up to _TICKS × 250 ms (plus the lookups) for every Afterplay.exe to be
; gone. Leaves $R0 = 0 if one is still running.
!macro afterplayWaitGoneFor _TICKS
  StrCpy $R2 0
  ${Do}
    Sleep 250
    IntOp $R2 $R2 + 1
    !insertmacro afterplayFindApp $R0
    ${If} $R0 != 0
    ${OrIf} $R2 >= ${_TICKS}
      ${ExitDo}
    ${EndIf}
  ${Loop}
!macroend

; Up to ~12-20 s: the app's own orderly quit is capped at 10 s.
!macro afterplayWaitGone
  !insertmacro afterplayWaitGoneFor 48
!macroend

; Kills whatever Afterplay.exe is still running (taskkill /F: Afterplay hides
; to the tray on WM_CLOSE, so a plain close would not quit it). Never /T: a
; game started from Afterplay is its child and must keep running. If it
; survives (an elevated copy), asks to close it by hand: Retry or Cancel.
!macro afterplayKillIfRunning
  !insertmacro afterplayFindApp $R0
  ${If} $R0 == 0
    DetailPrint "$(appClosing)"
    StrCpy $R2 0
    ${Do}
      ${If} $R2 == 0
        nsExec::Exec `"$SYSDIR\cmd.exe" /C taskkill /F /IM "${APP_EXECUTABLE_FILENAME}" /FI "USERNAME eq %USERNAME%"`
        Pop $R1
      ${EndIf}
      Sleep 250
      IntOp $R2 $R2 + 1
      !insertmacro afterplayFindApp $R0
      ${If} $R0 != 0
        ${ExitDo}
      ${EndIf}
      ${If} $R2 >= 20
        ${IfNot} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST|MB_SETFOREGROUND "$(appCannotBeClosed)" /SD IDCANCEL IDRETRY`
          Quit
        ${EndIf}
        StrCpy $R2 0
      ${EndIf}
    ${Loop}
  ${EndIf}
!macroend

!ifndef BUILD_UNINSTALLER
  ; _RETURN = 1 when the installed Afterplay understands
  ; --afterplay-quit-for-update (src/main/lifecycle/quitRequest.ts, first in
  ; 2.0.0-playtest.17). Unknown or unreadable versions count as older: an
  ; older build gets no request it cannot understand.
  !macro afterplayInstalledAppQuits _RETURN
    StrCpy ${_RETURN} "0"
    ReadRegStr $R3 SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
    StrCpy $R4 $R3 15
    ${If} $R4 == "2.0.0-playtest."
      StrCpy $R4 $R3 "" 15
      IntOp $R4 $R4 + 0
      ${If} $R4 >= 17
        StrCpy ${_RETURN} "1"
      ${EndIf}
    ${ElseIf} $R3 == "2.0.0"
      StrCpy ${_RETURN} "1"
    ${Else}
      StrCpy $R4 $R3 6
      ; Any other 2.0.0 pre-release is not one of ours: older.
      ${If} $R4 != "2.0.0-"
        ; The major version: NSIS reads the leading digits of "2.1.0" as 2.
        IntOp $R4 $R3 + 0
        ${If} $R4 >= 2
          StrCpy ${_RETURN} "1"
        ${EndIf}
      ${EndIf}
    ${EndIf}
  !macroend

  !macro afterplayCloseForInstall
    !insertmacro afterplayFindApp $R0
    ${If} $R0 == 0
      !insertmacro afterplayInstalledAppQuits $R5
      ${If} $R5 == "1"
      ${AndIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
        ; The second copy hands the request to the running one and exits;
        ; the running one quits cleanly (lifecycle/singleInstance.ts).
        Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --afterplay-quit-for-update'
        !insertmacro afterplayWaitGone
      ${EndIf}
      !insertmacro afterplayKillIfRunning
    ${EndIf}
  !macroend

  ; .onInit, after initMultiUser ($INSTDIR and SHELL_CONTEXT are set) and
  ; before the installer shows any window of its own.
  !macro customInit
    ${IfNot} ${isUpdated}
      !insertmacro afterplayCloseForInstall
    ${EndIf}
  !macroend

  ; V19-3: an Afterplay found by the install section was started AFTER
  ; customInit closed everything: by hand, in the first seconds of the
  ; install, so it is the build installed here and it has nothing of its own
  ; to finish (no session of this start, no library change). It used to wait
  ; the full 12-20 s of an orderly quit, silent behind its own window, and was
  ; killed then. Now it is asked to quit and given ~3 s, then closed.
  !macro afterplayCloseLateStart
    !insertmacro afterplayFindApp $R0
    ${If} $R0 == 0
      DetailPrint "$(appClosing)"
      !insertmacro afterplayInstalledAppQuits $R5
      ${If} $R5 == "1"
      ${AndIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
        Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --afterplay-quit-for-update'
        !insertmacro afterplayWaitGoneFor 12
      ${EndIf}
      !insertmacro afterplayKillIfRunning
    ${EndIf}
  !macroend

  ; V19-2: electron-builder's one-click template hides the progress window
  ; (HideWindow in doStartApp) and only then starts the app, so after an
  ; update there were 7-23 s with no window at all while the new build came
  ; up. Here, at the end of the install section and while the progress window
  ; is still up, the app is started the same way the template does it (as the
  ; signed-in user, through its Start menu link, with --updated on an update)
  ; and the installer waits, up to ~15 s, until a window titled Afterplay
  ; (the splash, a startup question, or the main window) is on screen. The
  ; template's own start that follows reaches the running app as a second
  ; instance and only brings its window forward (lifecycle/singleInstance.ts).
  ; Only where the template will start the app: never with /S unless --force-run.
  !macro afterplayStartAndWaitForWindow
    Var /GLOBAL afterplayStartArgs
    ${If} ${isUpdated}
      StrCpy $afterplayStartArgs "--updated"
    ${Else}
      StrCpy $afterplayStartArgs ""
    ${EndIf}
    DetailPrint "Starting ${PRODUCT_NAME}..."
    ${StdUtils.ExecShellAsUser} $R1 "$launchLink" "open" "$afterplayStartArgs"
    StrCpy $R2 0
    ${Do}
      Sleep 250
      IntOp $R2 $R2 + 1
      nsExec::Exec `"$SYSDIR\cmd.exe" /C tasklist /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /FI "WINDOWTITLE eq ${PRODUCT_NAME}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${APP_EXECUTABLE_FILENAME}\""`
      Pop $R0
      ${If} $R0 == 0
      ${OrIf} $R2 >= 60
        ${ExitDo}
      ${EndIf}
    ${Loop}
  !macroend

  !macro customInstall
    !ifdef ONE_CLICK
      !ifdef RUN_AFTER_FINISH
        ${IfNot} ${Silent}
        ${OrIf} ${isForceRun}
          !insertmacro afterplayStartAndWaitForWindow
        ${EndIf}
      !else
        ${If} ${isForceRun}
          !insertmacro afterplayStartAndWaitForWindow
        ${EndIf}
      !endif
    !endif
  !macroend
!endif

!ifdef BUILD_UNINSTALLER
  ; V17-2: the library question, in the language of electron-builder's own
  ; «Are you sure…?» right before it. Asked only when a person is
  ; uninstalling: not with /S, not when an update runs this uninstaller.
  ; The one-click uninstaller has no page to hold a checkbox, so this is a
  ; question whose default answer (Enter; Esc closes it as Cancel) keeps
  ; everything. Without /SD it shows even though the one-click uninstaller
  ; switches itself to silent right after this step.
  !macro afterplayAskAboutLibrary
    Var /GLOBAL afterplayDeleteData
    StrCpy $afterplayDeleteData "0"
    ${IfNot} ${Silent}
    ${AndIfNot} ${isUpdated}
      ; The primary language of the installer's language (LANGID & 0x3FF):
      ; 0x0A is Spanish, whatever the country.
      IntOp $R4 $LANGUAGE & 0x3FF
      ; The data folder: app.setName('Afterplay') in src/main/bootstrap/preReady.ts.
      ${If} $R4 == 10
        StrCpy $R3 "Tu biblioteca, tus sesiones y tus ajustes se guardan en:$\r$\n$APPDATA\Afterplay$\r$\n$\r$\nSi vuelves a instalar Afterplay, los abre tal como estaban.$\r$\n$\r$\n¿Borrarlos también? No se puede deshacer.$\r$\n$\r$\nSí: desinstalar y borrarlos.$\r$\nNo: desinstalar y conservarlos.$\r$\nCancelar: no desinstalar."
      ${Else}
        StrCpy $R3 "Your library, sessions and settings are kept in:$\r$\n$APPDATA\Afterplay$\r$\n$\r$\nIf you install Afterplay again, it opens them as they were.$\r$\n$\r$\nAlso delete your library and settings? This can't be undone.$\r$\n$\r$\nYes: uninstall and delete them.$\r$\nNo: uninstall and keep them.$\r$\nCancel: don't uninstall."
      ${EndIf}
      MessageBox MB_YESNOCANCEL|MB_ICONQUESTION|MB_DEFBUTTON2|MB_TOPMOST|MB_SETFOREGROUND "$R3" IDYES afterplay_delete_data IDNO afterplay_keep_data
      ; Cancel: nothing has been touched yet, the app included.
      Quit
      afterplay_delete_data:
        StrCpy $afterplayDeleteData "1"
      afterplay_keep_data:
    ${EndIf}
  !macroend
!endif

; ── THE "IS IT RUNNING?" STEP ───────────────────────────────────────────────
; Replaces electron-builder's _CHECK_APP_RUNNING. In the installer it runs in
; the install section, after customInit has normally closed the app already:
; it only acts if Afterplay was started again in between, or for an update
; started by the app itself. In the uninstaller it runs in un.onInit, right
; after «Are you sure…?».
!macro customCheckAppRunning
  !ifdef BUILD_UNINSTALLER
    !insertmacro afterplayAskAboutLibrary
    !insertmacro afterplayFindApp $R0
    ${If} $R0 == 0
      ${IfNot} ${isUpdated}
        DetailPrint "Asking ${PRODUCT_NAME} to close..."
        Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --afterplay-quit'
      ${EndIf}
      !insertmacro afterplayWaitGone
      !insertmacro afterplayKillIfRunning
    ${EndIf}
  !else
    ${If} ${isUpdated}
      ; Afterplay started this update and is quitting by itself.
      !insertmacro afterplayWaitGone
      !insertmacro afterplayKillIfRunning
    ${Else}
      ; customInit closed it already: one running now was started since (V19-3).
      !insertmacro afterplayCloseLateStart
    ${EndIf}
  !endif
!macroend

!ifdef BUILD_UNINSTALLER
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
!endif
