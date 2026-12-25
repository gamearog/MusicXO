# Only for a disposable Windows VM. Never run setup on a developer workstation.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'Installer tests require a GitHub-hosted Windows runner.'
}
$setup = (Resolve-Path 'release/musicXO Setup 1.1.0.exe').Path
$folder = Join-Path $env:RUNNER_TEMP 'MusicXO Test'
$app = Join-Path $folder 'musicXO.exe'
$uninstaller = Join-Path $folder 'Uninstall musicXO.exe'
$links = @(
    (Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'musicXO.lnk')
    (Join-Path ([Environment]::GetFolderPath('Programs')) 'musicXO.lnk')
)
function Get-MusicXORegistration {
    $root = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
    if (!(Test-Path -LiteralPath $root)) { return }
    Get-ItemProperty "$root\*" |
        Where-Object { $_.DisplayName -like 'musicXO*' }
}
if ((Test-Path $folder) -or (Get-MusicXORegistration) -or (Get-Process musicXO -ErrorAction SilentlyContinue)) {
    throw 'Expected a clean runner.'
}
function Invoke-SetupProcess($path, $arguments) {
    $p = Start-Process -WindowStyle Hidden -FilePath $path -ArgumentList $arguments -PassThru -Wait
    if ($p.ExitCode -ne 0) { throw "Setup process exited with $($p.ExitCode)" }
}
function Test-MusicXOInstall {
    Invoke-SetupProcess $setup "/S /currentuser /D=$folder"
    if ((Get-Item $app).VersionInfo.ProductVersion -notlike '1.1.0*' -or
        (Get-MusicXORegistration).DisplayVersion -ne '1.1.0' -or !(Test-Path $uninstaller)) {
        throw 'Unexpected installed version or registration'
    }
    $shell = New-Object -ComObject WScript.Shell
    foreach ($link in $links) {
        if (!(Test-Path $link) -or $shell.CreateShortcut($link).TargetPath -ne $app) {
            throw "Missing or incorrect shortcut $link"
        }
    }
    $base = (Resolve-Path 'release/win-unpacked').Path
    $files = Get-ChildItem -LiteralPath $base -File -Recurse
    foreach ($file in $files) {
        $installed = Join-Path $folder $file.FullName.Substring($base.Length + 1)
        if ((Get-FileHash $installed).Hash -ne (Get-FileHash $file.FullName).Hash) {
            throw "Installed content differs for $($file.Name)"
        }
    }
    Write-Host "Verified $($files.Count) installed files, both shortcuts and uninstaller registration."
    $p = Start-Process -WindowStyle Hidden -FilePath $app -ArgumentList "--user-data-dir=$env:RUNNER_TEMP\player-profile" -PassThru
    Start-Sleep -Seconds 8
    if ($p.HasExited -or !$p.Responding) { throw 'Packaged process failed to stay responsive' }
    $p.Kill($true)
    $p.WaitForExit()
    Invoke-SetupProcess $uninstaller '/S /currentuser'
    Start-Sleep -Seconds 3
    if ((Test-Path $app) -or (Get-MusicXORegistration) -or ($links | Where-Object { Test-Path $_ })) {
        throw 'Application, registration or shortcut left after uninstall'
    }
    Write-Host 'Verified application launch and silent removal.'
}
Write-Host 'Testing clean installation'
Test-MusicXOInstall
Write-Host 'Testing upgrade from the published beta'
$beta = Join-Path $env:RUNNER_TEMP 'beta.exe'
Invoke-WebRequest 'https://github.com/gamearog/MusicXO/releases/download/MusicXO_V1.0/musicXO.Setup.1.0.0.exe' -OutFile $beta
if ((Get-FileHash $beta).Hash -ne '69dbfd4ba97690fe7eadadae97a408bdf0cf354b1edd7be5b8da8d44d3b33ba1') {
    throw 'Beta installer digest mismatch'
}
Invoke-SetupProcess $beta "/S /currentuser /D=$folder"
if (!(Test-Path $app) -or (Get-MusicXORegistration).DisplayVersion -ne '1.0.0') { throw 'Beta not installed' }
Test-MusicXOInstall
