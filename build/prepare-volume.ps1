# Build the packaged CLI locally without embedding a developer PDB path.
$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$source = Join-Path $PSScriptRoot 'Volume.cs'
$target = Join-Path $PSScriptRoot '../electron/bin/volume.exe'
if (!(Test-Path -LiteralPath $compiler)) { throw 'The .NET Framework x64 C# compiler is required.' }
& $compiler /nologo /target:exe /platform:x64 /debug- /optimize+ "/out:$target" $source
if ($LASTEXITCODE -ne 0) { throw 'Failed to build the Windows volume helper.' }
