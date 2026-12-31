$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object Text.UTF8Encoding($false)
$request = [Console]::In.ReadToEnd() | ConvertFrom-Json
if (!$request.wav -or ![IO.File]::Exists($request.wav)) { throw 'Audio file missing' }
$player = [System.Media.SoundPlayer]::new([string]$request.wav)
try {
  $player.Load()
  $player.PlaySync()
} finally {
  $player.Dispose()
}
