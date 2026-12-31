param([switch]$Classic,[switch]$NoBrowser)
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$node=(Get-Command node.exe -ErrorAction SilentlyContinue)
if(!$node){throw 'Install Node.js 24 from https://nodejs.org/ first.'}
$major=[int]((& $node.Source --version).TrimStart('v').Split('.')[0])
if($major -lt 24){throw 'Node.js 24 or newer is required.'}
$env:KURANTY_GAME_MODE='local'
function IsPrivate([string]$ip){
  if($ip -notmatch '^\d{1,3}(\.\d{1,3}){3}$'){return $false}
  $n=@($ip.Split('.')|ForEach-Object {[int]$_});if(($n|Where-Object {$_ -gt 255}).Count){return $false}
  return $n[0] -eq 10 -or ($n[0] -eq 172 -and $n[1] -ge 16 -and $n[1] -le 31) -or ($n[0] -eq 192 -and $n[1] -eq 168)
}
$candidates=@()
try{
 $physical=@(Get-NetAdapter -Physical -ErrorAction Stop|Where-Object Status -eq 'Up')
 foreach($nic in $physical){foreach($addr in Get-NetIPAddress -InterfaceIndex $nic.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue){if(IsPrivate $addr.IPAddress){$candidates+= [pscustomobject]@{IP=$addr.IPAddress;Label=$nic.InterfaceDescription}}}}
}catch{}
if(!$candidates.Count){
 foreach($nic in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()){
  if($nic.OperationalStatus -ne 'Up' -or $nic.NetworkInterfaceType -notin @('Ethernet','Wireless80211') -or ($nic.Name+' '+$nic.Description) -match 'VPN|Virtual|Hyper-V|WSL|TAP|TUN|Loopback|Radmin'){continue}
  foreach($addr in $nic.GetIPProperties().UnicastAddresses){$ip=$addr.Address.ToString();if(IsPrivate $ip){$candidates += [pscustomobject]@{IP=$ip;Label=$nic.Description}}}
 }
}
if($env:KURANTY_LAN_IP -and $candidates.IP -notcontains $env:KURANTY_LAN_IP){throw 'KURANTY_LAN_IP does not match an active private Wi-Fi/Ethernet interface. Remove it or select the correct interface.'}
if(!$env:KURANTY_LAN_IP -and $candidates.Count){
 Write-Host 'Select the actual home Wi-Fi/Ethernet interface for phones (0 = one PC only):'
 for($i=0;$i -lt $candidates.Count;$i++){Write-Host ("{0}. {1} {2}" -f ($i+1),$candidates[$i].IP,$candidates[$i].Label)}
 $choice=Read-Host 'Number (Enter = one PC only)'
 if($choice -match '^\d+$' -and [int]$choice -ge 1 -and [int]$choice -le $candidates.Count){$env:KURANTY_LAN_IP=$candidates[[int]$choice-1].IP}
}
$runtime=Join-Path $root '.runtime'
$piper=Join-Path $runtime 'venv\Scripts\piper.exe';$model=Join-Path $runtime 'models\ru_RU-dmitri-medium.onnx'
if(!$env:KURANTY_PIPER_EXECUTABLE -and (Test-Path -LiteralPath $piper)){$env:KURANTY_PIPER_EXECUTABLE=$piper}
if(!$env:KURANTY_PIPER_MODEL -and (Test-Path -LiteralPath $model) -and (Test-Path -LiteralPath ($model+'.json'))){$env:KURANTY_PIPER_MODEL=$model}
if($env:KURANTY_PIPER_MODEL -and !$env:KURANTY_PIPER_NAME){$env:KURANTY_PIPER_NAME='Dmitri';$env:KURANTY_PIPER_GENDER='male'}
$env:PYTHONUTF8='1'
try{$existing=Invoke-RestMethod 'http://127.0.0.1:8765/health' -TimeoutSec 4;if(!$existing.model){throw 'Different service'};Write-Host 'Kuranty server is already running.'}
catch{
 $p=Start-Process -FilePath $node.Source -ArgumentList 'companion/server.mjs' -WorkingDirectory $root -WindowStyle Hidden -PassThru
 Start-Sleep 2
 try {Invoke-RestMethod 'http://127.0.0.1:8765/health' -TimeoutSec 8|Out-Null}
 catch {throw 'Server did not start. Check whether port 8765 is already occupied.'}
}
$url=if($Classic){'http://127.0.0.1:8765/'}else{'http://127.0.0.1:8765/auto'}
Write-Host "Open $url"
if(!$NoBrowser){Start-Process $url}