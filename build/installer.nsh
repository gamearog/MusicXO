!include "LogicLib.nsh"

!ifndef BUILD_UNINSTALLER

!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro licensePage
  !define MUI_PAGE_HEADER_TEXT "Terms and Conditions"
  !define MUI_PAGE_HEADER_SUBTEXT "Please read the following terms before continuing with the installation."
  !define MUI_LICENSEPAGE_TEXT_TOP "Please read the following terms before continuing with the installation."
  !define MUI_LICENSEPAGE_CHECKBOX
  !define MUI_LICENSEPAGE_CHECKBOX_TEXT "I accept the Terms and Conditions"
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW LicenseShow
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE LicenseLeave
  !insertmacro MUI_PAGE_LICENSE "${BUILD_RESOURCES_DIR}\terms.rtf"
!macroend

Function LicenseShow
  FindWindow $R0 "#32770" "" $HWNDPARENT
  GetDlgItem $R1 $R0 1034 ; Checkbox ID in NSIS license page
  ${If} $R1 != 0
    ; Reset checkbox to unchecked
    SendMessage $R1 0x00F1 0 0 ; BM_SETCHECK 0
    ; Strictly disable Next button until explicitly checked
    GetDlgItem $R2 $HWNDPARENT 1 ; IDOK = 1 (Next)
    EnableWindow $R2 0
  ${EndIf}
FunctionEnd

Function LicenseLeave
  FindWindow $R0 "#32770" "" $HWNDPARENT
  GetDlgItem $R1 $R0 1034 ; Checkbox ID
  ${If} $R1 != 0
    SendMessage $R1 0x00F0 0 0 $R2 ; BM_GETCHECK
    ${If} $R2 != 1
      Abort ; Block advancing unless acceptance checkbox is checked
    ${EndIf}
  ${EndIf}
FunctionEnd

!endif
