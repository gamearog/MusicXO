# Verify the saved helper or extract only that file from the pinned npm package.
$ErrorActionPreference = 'Stop'
$expected = '9F0E5F9A6600D28A687460A46828C068E5A00C6E43FC4F6A6453509A72E6DDB4'
$target = Join-Path $PSScriptRoot '../electron/bin/volume.exe'
if (Test-Path -LiteralPath $target) {
    if ((Get-FileHash -LiteralPath $target).Hash -ne $expected) {
        throw 'Unexpected volume helper. Refusing to replace it.'
    }
    return
}

$cache = Join-Path $PSScriptRoot '../release/helper'
New-Item -ItemType Directory -Path $cache -Force | Out-Null
npm pack loudness@0.4.2 --ignore-scripts --pack-destination $cache --silent
if ($LASTEXITCODE -ne 0) { throw 'Package retrieval failed' }
$archive = Join-Path $cache 'loudness-0.4.2.tgz'
if ((Get-FileHash $archive).Hash -ne '9FB6BD8AA1AB311C5B1112FF6CE748478B20B2B5FDB239610B22F6370333049B') { throw 'Unexpected package checksum' }
$member = 'package/impl/windows/adjust_get_current_system_volume_vista_plus.exe'
tar.exe -xf $archive -C $cache $member
if ($LASTEXITCODE -ne 0) { throw 'Helper extraction failed' }
$helper = Join-Path $cache $member
if ((Get-FileHash $helper).Hash -ne $expected) { throw 'Unexpected helper checksum' }
[IO.File]::Copy($helper, $target, $false)
