[CmdletBinding(DefaultParameterSetName = 'Single')]
param(
    [Parameter(Mandatory = $true, Position = 0)][string]$KrpanoTools,
    [Parameter(Mandatory = $true, Position = 1, ParameterSetName = 'Single')][string]$Panorama,
    [Parameter(Mandatory = $true, ParameterSetName = 'Series')][string]$PanoramaDirectory,
    [Parameter(ParameterSetName = 'Single')]
    [switch]$AllowEvaluation
)

$ErrorActionPreference = 'Stop'
$tool = (Get-Item -LiteralPath $KrpanoTools).FullName
$toolFolder = Split-Path -Parent $tool
$output = Join-Path (Split-Path -Parent $PSScriptRoot) 'public/tour'
$stage = Join-Path ([IO.Path]::GetTempPath()) ('virtualshop-tour-' + [guid]::NewGuid())
if ($PSCmdlet.ParameterSetName -eq 'Single') {
    $master = (Get-Item -LiteralPath $Panorama).FullName
    $notice = (Get-Item -LiteralPath (Join-Path $toolFolder 'license.txt')).FullName
} else {
    $masters = @(Get-ChildItem -LiteralPath $PanoramaDirectory -File | Where-Object { $_.Extension -in '.jpg', '.jpeg' })
}

function New-PanoramaTiles([string]$SourceFile, [string]$BuildDirectory) {
    [void][IO.Directory]::CreateDirectory($BuildDirectory)
    $nativeMessages = & $tool makepano ("-config=" + $config) ("-output=" + $BuildDirectory) $SourceFile 2>&1
    $nativeStatus = $LASTEXITCODE
    if ($nativeStatus -ne 0) { throw "makepano : code de sortie $nativeStatus." }
    if (-not $AllowEvaluation -and ($nativeMessages -match '(?i)not registered|unregistered|demo version')) {
        throw 'makepano signale une version non enregistrée.'
    }
    $tiles = @(Get-ChildItem -LiteralPath (Join-Path $BuildDirectory 'tiles') -Recurse -File)
    $preview = Get-Item -LiteralPath (Join-Path $BuildDirectory 'preview.jpg')
    if ($tiles.Count -ne 126 -or $preview.Length -eq 0) { throw 'Les 126 tuiles et leur aperçu sont requis.' }
    foreach ($face in 'f','b','l','r','u','d') {
        foreach ($level in 1..3) {
            $side = [int][Math]::Pow(2, $level - 1)
            foreach ($row in 1..$side) {
                foreach ($column in 1..$side) {
                    $tile = Get-Item -LiteralPath (Join-Path $BuildDirectory "tiles/$face/$level/$row-$column.jpg")
                    if ($tile.Length -eq 0) { throw "Tuile vide : $face/$level/$row-$column." }
                }
            }
        }
    }
}

[void][IO.Directory]::CreateDirectory($stage)
try {
    $reader = Join-Path $stage 'viewer.js'
    $messages = & $tool protect ("-o=" + $reader) -noex 2>&1
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $reader)) {
        throw 'La génération du lecteur krpano a échoué.'
    }
    $evaluation = [bool]($messages -match '(?i)not registered|unregistered|demo version')
    if ($evaluation -and -not $AllowEvaluation) {
        throw 'Le générateur signale une licence non enregistrée. Utilisez krpano Tools ou spécifiez -AllowEvaluation pour une recette locale.'
    }

    $config = Join-Path $stage 'tiles.config'
    @'
panotype=sphere
hfov=360
converttocube=true
multires=true
tilesize=512
levelsizes=512,1024,2048
tilepath=%OUTPUTPATH%/tiles/[c]/%l/%v-%h.jpg
preview=true
cspreview=true
previewcssize=128
previewpath=%OUTPUTPATH%/preview.jpg
format=jpg
jpegquality=82
jpegoptimize=true
parsegps=false
xml=false
html=false
waitkey=false
'@ | Set-Content -LiteralPath $config -Encoding Ascii
    if ($PSCmdlet.ParameterSetName -eq 'Series') {
        $scenes = Join-Path $output 'scenes'
        $failures = @()
        foreach ($index in 1..13) {
            $number = '{0:D2}' -f $index
            $scene = "p$number"
            try {
                $match = @($masters | Where-Object { $_.BaseName -eq $number -or $_.BaseName.EndsWith("($number)") })
                if ($match.Count -ne 1) { throw "Un seul JPG numéroté $number est requis (trouvés : $($match.Count))." }
                $generated = Join-Path $stage $scene
                New-PanoramaTiles $match[0].FullName $generated
                $targetScene = Join-Path $scenes $scene
                [void][IO.Directory]::CreateDirectory($targetScene)
                foreach ($artifact in 'tiles','preview.jpg') {
                    Copy-Item -LiteralPath (Join-Path $generated $artifact) -Destination $targetScene -Recurse -Force
                }
                Write-Output "$scene : makepano 0, 126 tuiles et scenes/$scene/preview.jpg."
            } catch {
                $failures += $scene
                Write-Warning ("${scene} : " + $_.Exception.Message)
            }
        }
        if ($failures.Count) { throw ('Scènes en échec : ' + ($failures -join ', ')) }
        return
    }
    New-PanoramaTiles $master $stage
    [void][IO.Directory]::CreateDirectory($output)
    foreach ($artifact in @('viewer.js', 'preview.jpg', 'tiles')) {
        Copy-Item -LiteralPath (Join-Path $stage $artifact) -Destination $output -Recurse -Force
    }
    Copy-Item -LiteralPath $notice -Destination (Join-Path $output 'krpano-license.txt') -Force
    if ($evaluation) { Write-Output '126 tuiles et lecteur générés pour évaluation, avec les filigranes de krpano.' }
    else { Write-Output '126 tuiles et lecteur générés avec la licence enregistrée.' }
}
finally {
    $tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
    $stagePath = [IO.Path]::GetFullPath($stage)
    if ([IO.Path]::GetDirectoryName($stagePath) -eq $tempRoot -and [IO.Path]::GetFileName($stagePath) -match '^virtualshop-tour-[a-f0-9-]{36}$') {
        Remove-Item -LiteralPath $stagePath -Recurse -Force
    }
}
