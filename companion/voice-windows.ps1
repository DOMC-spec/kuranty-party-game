# Static helper; all untrusted phrase/voice data is passed through UTF-8 stdin JSON.
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
$request = [Console]::In.ReadToEnd() | ConvertFrom-Json
function WinRtVoices {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime]
  return [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices
}
function SapiSynth {
  Add-Type -AssemblyName System.Speech
  return New-Object System.Speech.Synthesis.SpeechSynthesizer
}
if ($request.action -eq 'list') {
  $all = @()
  try {
    foreach ($v in (WinRtVoices)) {
      if ($v.Language -notmatch '^ru(-|$)') { continue }
      $quality = if ($v.DisplayName -match 'Natural|Neural|Нейро|Естествен') {'neural'} else {'standard'}
      $all += @{id=('winrt:'+$v.Id);name=$v.DisplayName;lang=$v.Language;gender=$v.Gender.ToString().ToLowerInvariant();provider='winrt';quality=$quality}
    }
  } catch {}
  try {
    $s = SapiSynth
    try {
      foreach ($installed in $s.GetInstalledVoices()) {
        $v = $installed.VoiceInfo
        if (!$installed.Enabled -or $v.Culture.Name -notmatch '^ru(-|$)') { continue }
        $all += @{id=('sapi:'+$v.Id);name=$v.Name;lang=$v.Culture.Name;gender=$v.Gender.ToString().ToLowerInvariant();provider='sapi';quality='standard'}
      }
    } finally { $s.Dispose() }
  } catch {}
  [Console]::Write((ConvertTo-Json -InputObject @($all) -Compress -Depth 4))
  exit
}
if ($request.action -ne 'say' -or [string]::IsNullOrWhiteSpace($request.text) -or $request.text.Length -gt 700) { throw 'Invalid request' }
$memory = New-Object IO.MemoryStream
try {
 if ($request.voiceId.StartsWith('winrt:')) {
   $voices = @(WinRtVoices)
   $voice = $voices | Where-Object { ('winrt:'+$_.Id) -ceq $request.voiceId -and $_.Language -match '^ru(-|$)' } | Select-Object -First 1
   if (!$voice) { throw 'Voice not found' }
   $s = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::new()
   try {
     $s.Voice = $voice
     $operation = $s.SynthesizeTextToStreamAsync([string]$request.text)
     $method = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetGenericArguments().Length -eq 1 -and $_.GetParameters().Length -eq 1 } | Select-Object -First 1
     $type = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime]
     $task = $method.MakeGenericMethod($type).Invoke($null,@($operation))
     $task.GetAwaiter().GetResult() | Out-Null
     $stream = $task.Result
     try {
       $netStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream.GetInputStreamAt(0))
       try { $netStream.CopyTo($memory) } finally { $netStream.Dispose() }
     } finally { $stream.Dispose() }
   } finally { $s.Dispose() }
 } elseif ($request.voiceId.StartsWith('sapi:')) {
   $s = SapiSynth
   try {
     $voice = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and ('sapi:'+$_.VoiceInfo.Id) -ceq $request.voiceId -and $_.VoiceInfo.Culture.Name -match '^ru(-|$)' } | Select-Object -First 1
     if (!$voice) { throw 'Voice not found' }
     $s.SelectVoice($voice.VoiceInfo.Name)
     $s.SetOutputToWaveStream($memory)
     $s.Speak([string]$request.text)
     $s.SetOutputToNull()
   } finally { $s.Dispose() }
 } else { throw 'Unknown voice provider' }
 [Console]::Write([Convert]::ToBase64String($memory.ToArray()))
} finally { $memory.Dispose() }
