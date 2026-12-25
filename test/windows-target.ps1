# A small app for test/windows.js to press keys in and drag from: a menu bar, a text box with everything selected,
# and a patch that can be dragged as a picture file. It writes what happens to it into a file.
param([string]$log, [string]$picture)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$f = New-Object Windows.Forms.Form
$f.Text = 'Pandora test target'; $f.StartPosition = 'Manual'; $f.Location = New-Object Drawing.Point 60, 420; $f.Size = New-Object Drawing.Size 420, 300
$m = New-Object Windows.Forms.MenuStrip; [void]$m.Items.Add('&View'); [void]$m.Items.Add('&Colour'); $f.MainMenuStrip = $m
$t = New-Object Windows.Forms.TextBox; $t.Multiline = $true; $t.Location = New-Object Drawing.Point 10, 40; $t.Size = New-Object Drawing.Size 380, 60
$t.Text = 'Words from another app'; $t.HideSelection = $false
$p = New-Object Windows.Forms.Panel; $p.BackColor = 'Purple'; $p.Location = New-Object Drawing.Point 10, 120; $p.Size = New-Object Drawing.Size 120, 100
function Say($x) { [IO.File]::AppendAllText($log, "$x`n") }
$m.add_MenuActivate({ Say 'menu' })
$t.add_TextChanged({ Say "text:$($t.Text)" })
$p.add_MouseDown({ Say 'drag'; $d = New-Object Windows.Forms.DataObject; $l = New-Object Collections.Specialized.StringCollection; [void]$l.Add($picture); $d.SetFileDropList($l); $r = $p.DoDragDrop($d, 'Copy'); Say "dropped:$r" })
$f.Controls.AddRange(@($t, $p, $m))
$f.add_Shown({ $f.Activate(); $t.Focus(); $t.SelectAll(); Say 'ready' })
[Windows.Forms.Application]::Run($f)
