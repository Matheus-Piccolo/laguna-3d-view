Unicode true
!include MUI2.nsh
!include FileFunc.nsh
!define APP "Laguna 3D View"
!define EXE "Laguna 3D View.exe"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Laguna3DView"
Name "${APP}"
OutFile "saida/Instalar-Laguna-3D-View.exe"
; Só para o usuário atual: não pede administrador. Pasta fixa, para a desinstalação nunca apagar outra coisa.
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Laguna 3D View"
SetCompressor /SOLID lzma
VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1033 ProductName "${APP}"
VIAddVersionKey /LANG=1033 FileDescription "Instalador do ${APP}"
VIAddVersionKey /LANG=1033 FileVersion "${VERSAO}"
VIAddVersionKey /LANG=1033 LegalCopyright "Matheus Gonçalves Piccolo"
!define MUI_ICON "build/icon.ico"
!define MUI_UNICON "build/icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "$(ABRIR)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
; O instalador aparece no idioma do Windows; inglês quando não for um destes
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "PortugueseBR"
!insertmacro MUI_LANGUAGE "Portuguese"
!insertmacro MUI_LANGUAGE "Italian"
!insertmacro MUI_LANGUAGE "Spanish"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "French"
!macro TXT ID EN PT IT ES DE FR
  LangString ${ID} ${LANG_ENGLISH} "${EN}"
  LangString ${ID} ${LANG_PORTUGUESEBR} "${PT}"
  LangString ${ID} ${LANG_PORTUGUESE} "${PT}"
  LangString ${ID} ${LANG_ITALIAN} "${IT}"
  LangString ${ID} ${LANG_SPANISH} "${ES}"
  LangString ${ID} ${LANG_GERMAN} "${DE}"
  LangString ${ID} ${LANG_FRENCH} "${FR}"
!macroend
!insertmacro TXT ABRIR "Open ${APP}" "Abrir o ${APP}" "Apri ${APP}" "Abrir ${APP}" "${APP} öffnen" "Ouvrir ${APP}"
!insertmacro TXT FECHE "Close ${APP} to continue." "Feche o ${APP} para continuar." "Chiudi ${APP} per continuare." "Cierre ${APP} para continuar." "Schließen Sie ${APP}, um fortzufahren." "Fermez ${APP} pour continuer."
!insertmacro TXT FECHEV "Close Visualizador IFC to continue." "Feche o Visualizador IFC para continuar." "Chiudi Visualizador IFC per continuare." "Cierre Visualizador IFC para continuar." "Schließen Sie Visualizador IFC, um fortzufahren." "Fermez Visualizador IFC pour continuer."
!insertmacro TXT FECHEW "Close Vincula to continue." "Feche o Vincula para continuar." "Chiudi Vincula per continuare." "Cierre Vincula para continuar." "Schließen Sie Vincula, um fortzufahren." "Fermez Vincula pour continuer."
!insertmacro TXT MODELO "IFC model" "Modelo IFC" "Modello IFC" "Modelo IFC" "IFC-Modell" "Modèle IFC"
!insertmacro TXT PROJETO "${APP} project" "Projeto do ${APP}" "Progetto di ${APP}" "Proyecto de ${APP}" "Projekt von ${APP}" "Projet ${APP}"

!macro FECHADO ALVO AVISO
  !define ID ${__LINE__}
  tenta_${ID}:
  IfFileExists "${ALVO}" 0 livre_${ID}
  ClearErrors
  FileOpen $0 "${ALVO}" a
  IfErrors 0 fecha_${ID}
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(${AVISO})" /SD IDCANCEL IDRETRY tenta_${ID}
  Abort
  fecha_${ID}:
  FileClose $0
  livre_${ID}:
  !undef ID
!macroend

; Nomes anteriores do programa: tira a versão antiga para não ficarem as duas
!macro ANTIGO NOME CHAVE AVISO
  !insertmacro FECHADO "$LOCALAPPDATA\Programs\${NOME}\${NOME}.exe" ${AVISO}
  IfFileExists "$LOCALAPPDATA\Programs\${NOME}\${NOME}.exe" 0 +2
  RMDir /r "$LOCALAPPDATA\Programs\${NOME}"
  Delete "$SMPROGRAMS\${NOME}.lnk"
  Delete "$DESKTOP\${NOME}.lnk"
  DeleteRegKey HKCU "Software\Classes\${CHAVE}.Modelo"
  DeleteRegKey HKCU "Software\Classes\${CHAVE}.Projeto"
  DeleteRegValue HKCU "Software\Classes\.ifc\OpenWithProgids" "${CHAVE}.Modelo"
  DeleteRegValue HKCU "Software\Classes\.ifczip\OpenWithProgids" "${CHAVE}.Modelo"
  DeleteRegValue HKCU "Software\Classes\.stp\OpenWithProgids" "${CHAVE}.Modelo"
  DeleteRegValue HKCU "Software\Classes\.step\OpenWithProgids" "${CHAVE}.Modelo"
  DeleteRegValue HKCU "Software\Classes\.dwg\OpenWithProgids" "${CHAVE}.Modelo"
  DeleteRegValue HKCU "Software\Classes\.dxf\OpenWithProgids" "${CHAVE}.Modelo"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${CHAVE}"
!macroend

Section
  !insertmacro ANTIGO "Visualizador IFC" "VisualizadorIFC" FECHEV
  !insertmacro ANTIGO "Vincula" "Vincula" FECHEW
  !insertmacro FECHADO "$INSTDIR\${EXE}" FECHE
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "saida/win-unpacked/*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}"
  ; .ifc entra em "Abrir com", sem trocar o programa padrão da pessoa
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Modelo" "" "$(MODELO)"
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Modelo\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Modelo\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.ifc\OpenWithProgids" "Laguna3DView.Modelo" ""
  WriteRegStr HKCU "Software\Classes\.ifczip\OpenWithProgids" "Laguna3DView.Modelo" ""
  WriteRegStr HKCU "Software\Classes\.stp\OpenWithProgids" "Laguna3DView.Modelo" ""
  WriteRegStr HKCU "Software\Classes\.step\OpenWithProgids" "Laguna3DView.Modelo" ""
  WriteRegStr HKCU "Software\Classes\.dwg\OpenWithProgids" "Laguna3DView.Modelo" ""
  WriteRegStr HKCU "Software\Classes\.dxf\OpenWithProgids" "Laguna3DView.Modelo" ""
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Projeto" "" "$(PROJETO)"
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Projeto\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Projeto\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.vifc" "" "Laguna3DView.Projeto"
  WriteRegStr HKCU "${UN}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${UN}" "Publisher" "Matheus Gonçalves Piccolo"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UN}" "EstimatedSize" "$0"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section Uninstall
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Laguna 3D View"
  !insertmacro FECHADO "$INSTDIR\${EXE}" FECHE
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR"
  Delete "$SMPROGRAMS\${APP}.lnk"
  Delete "$DESKTOP\${APP}.lnk"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.Modelo"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.Projeto"
  DeleteRegValue HKCU "Software\Classes\.ifc\OpenWithProgids" "Laguna3DView.Modelo"
  DeleteRegValue HKCU "Software\Classes\.ifczip\OpenWithProgids" "Laguna3DView.Modelo"
  DeleteRegValue HKCU "Software\Classes\.stp\OpenWithProgids" "Laguna3DView.Modelo"
  DeleteRegValue HKCU "Software\Classes\.step\OpenWithProgids" "Laguna3DView.Modelo"
  DeleteRegValue HKCU "Software\Classes\.dwg\OpenWithProgids" "Laguna3DView.Modelo"
  DeleteRegValue HKCU "Software\Classes\.dxf\OpenWithProgids" "Laguna3DView.Modelo"
  DeleteRegKey HKCU "Software\Classes\.vifc"
  DeleteRegKey HKCU "${UN}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
