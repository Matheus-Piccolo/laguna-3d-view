Unicode true
!include MUI2.nsh
!include FileFunc.nsh
!define APP "Prosperus View"
!define EXE "Prosperus View.exe"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\ProsperusView"
Name "${APP}"
OutFile "saida/Instalar-Prosperus-View.exe"
; Só para o usuário atual: não pede administrador. Pasta fixa, para a desinstalação nunca apagar outra coisa.
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Prosperus View"
SetCompressor /SOLID lzma
VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1033 ProductName "${APP}"
VIAddVersionKey /LANG=1033 FileDescription "Instalador do ${APP}"
VIAddVersionKey /LANG=1033 FileVersion "${VERSAO}"
VIAddVersionKey /LANG=1033 LegalCopyright "Matheus Piccolo"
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
!insertmacro TXT FECHEL "Close Laguna 3D View to continue." "Feche o Laguna 3D View para continuar." "Chiudi Laguna 3D View per continuare." "Cierre Laguna 3D View para continuar." "Schließen Sie Laguna 3D View, um fortzufahren." "Fermez Laguna 3D View pour continuer."
!insertmacro TXT FECHEW "Close Vincula to continue." "Feche o Vincula para continuar." "Chiudi Vincula per continuare." "Cierre Vincula para continuar." "Schließen Sie Vincula, um fortzufahren." "Fermez Vincula pour continuer."
; As chaves Laguna3DView.* são internas e ficam com o nome antigo de propósito: trocar faria o Windows esquecer o programa padrão de cada formato
; Nome neutro da chave antiga, que servia a todos os formatos: quem já escolheu o Laguna como padrão continua ligado a ela
!insertmacro TXT MODELO "3D model" "Modelo 3D" "Modello 3D" "Modelo 3D" "3D-Modell" "Modèle 3D"
!macro TIPO F
  !insertmacro TXT T_${F} "${F} model" "Modelo ${F}" "Modello ${F}" "Modelo ${F}" "${F}-Modell" "Modèle ${F}"
!macroend
!insertmacro TIPO IFC
!insertmacro TIPO STEP
!insertmacro TIPO DWG
!insertmacro TIPO DXF
!insertmacro TIPO NWD
!insertmacro TIPO NWC
!insertmacro TIPO SLDPRT
!insertmacro TIPO SLDASM
!insertmacro TIPO RVM
!insertmacro TIPO RVT
!insertmacro TIPO IPT
!insertmacro TIPO IAM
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

; Cada formato tem o seu tipo, para o Windows mostrar o nome certo na pasta
!macro REGTIPO F
  WriteRegStr HKCU "Software\Classes\Laguna3DView.${F}" "" "$(T_${F})"
  WriteRegStr HKCU "Software\Classes\Laguna3DView.${F}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\Laguna3DView.${F}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
!macroend
!macro REGEXT E F
  DeleteRegValue HKCU "Software\Classes\.${E}\OpenWithProgids" "Laguna3DView.Modelo"
  WriteRegStr HKCU "Software\Classes\.${E}\OpenWithProgids" "Laguna3DView.${F}" ""
!macroend
!macro TIRAEXT E F
  DeleteRegValue HKCU "Software\Classes\.${E}\OpenWithProgids" "Laguna3DView.Modelo"
  DeleteRegValue HKCU "Software\Classes\.${E}\OpenWithProgids" "Laguna3DView.${F}"
!macroend

Section
  !insertmacro ANTIGO "Visualizador IFC" "VisualizadorIFC" FECHEV
  !insertmacro ANTIGO "Vincula" "Vincula" FECHEW
  !insertmacro ANTIGO "Laguna 3D View" "Laguna3DView" FECHEL
  Delete "$SMPROGRAMS\Laguna 2D View.lnk"
  !insertmacro FECHADO "$INSTDIR\${EXE}" FECHE
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "saida/win-unpacked/*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$SMPROGRAMS\Prosperus View 2D.lnk" "$INSTDIR\${EXE}" "--2d"
  ; Os formatos entram em "Abrir com", sem trocar o programa padrão da pessoa
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Modelo" "" "$(MODELO)"
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Modelo\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Modelo\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  !insertmacro REGTIPO IFC
  !insertmacro REGTIPO STEP
  !insertmacro REGTIPO DWG
  !insertmacro REGTIPO DXF
  !insertmacro REGTIPO NWD
  !insertmacro REGTIPO NWC
  !insertmacro REGTIPO SLDPRT
  !insertmacro REGTIPO SLDASM
  !insertmacro REGTIPO RVM
  !insertmacro REGTIPO RVT
  !insertmacro REGTIPO IPT
  !insertmacro REGTIPO IAM
  !insertmacro REGEXT ifc IFC
  !insertmacro REGEXT ifczip IFC
  !insertmacro REGEXT stp STEP
  !insertmacro REGEXT step STEP
  !insertmacro REGEXT dwg DWG
  !insertmacro REGEXT dxf DXF
  !insertmacro REGEXT nwd NWD
  !insertmacro REGEXT nwc NWC
  !insertmacro REGEXT sldprt SLDPRT
  !insertmacro REGEXT sldasm SLDASM
  !insertmacro REGEXT ipt IPT
  !insertmacro REGEXT iam IAM
  !insertmacro REGEXT rvm RVM
  !insertmacro REGEXT rvt RVT
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Projeto" "" "$(PROJETO)"
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Projeto\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\Laguna3DView.Projeto\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.vifc" "" "Laguna3DView.Projeto"
  ; Preferência de placa de vídeo do Windows, só para este programa: alto desempenho. Se a pessoa já escolheu outra, fica a dela
  ReadRegStr $0 HKCU "Software\Microsoft\DirectX\UserGpuPreferences" "$INSTDIR\${EXE}"
  StrCmp $0 "" 0 +2
  WriteRegStr HKCU "Software\Microsoft\DirectX\UserGpuPreferences" "$INSTDIR\${EXE}" "GpuPreference=2;"
  WriteRegStr HKCU "${UN}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${UN}" "Publisher" "Matheus Piccolo"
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
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Prosperus View"
  !insertmacro FECHADO "$INSTDIR\${EXE}" FECHE
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR"
  DeleteRegValue HKCU "Software\Microsoft\DirectX\UserGpuPreferences" "$INSTDIR\${EXE}"
  Delete "$SMPROGRAMS\${APP}.lnk"
  Delete "$DESKTOP\${APP}.lnk"
  Delete "$SMPROGRAMS\Prosperus View 2D.lnk"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.Modelo"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.Projeto"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.IFC"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.STEP"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.DWG"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.DXF"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.NWD"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.NWC"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.SLDPRT"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.SLDASM"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.RVM"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.RVT"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.IPT"
  DeleteRegKey HKCU "Software\Classes\Laguna3DView.IAM"
  !insertmacro TIRAEXT ifc IFC
  !insertmacro TIRAEXT ifczip IFC
  !insertmacro TIRAEXT stp STEP
  !insertmacro TIRAEXT step STEP
  !insertmacro TIRAEXT dwg DWG
  !insertmacro TIRAEXT dxf DXF
  !insertmacro TIRAEXT nwd NWD
  !insertmacro TIRAEXT nwc NWC
  !insertmacro TIRAEXT sldprt SLDPRT
  !insertmacro TIRAEXT sldasm SLDASM
  !insertmacro TIRAEXT ipt IPT
  !insertmacro TIRAEXT iam IAM
  !insertmacro TIRAEXT rvm RVM
  !insertmacro TIRAEXT rvt RVT
  DeleteRegKey HKCU "Software\Classes\.vifc"
  DeleteRegKey HKCU "${UN}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
