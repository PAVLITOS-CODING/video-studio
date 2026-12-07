# Takes the hidden Google Flow Chrome window off the Windows taskbar (or puts it back), so the person does not see an
# icon that opens nothing. The window stays a normal, shown window (only its taskbar button goes), so Chrome and Flow
# keep treating the page as visible. Used by studio/gen/providers/flow-window.mjs.
#   powershell -NoProfile -Command "& { . .\flow-taskbar.ps1 } hide 9333"
param([ValidateSet("hide", "show")][string]$Mode = "hide", [int]$Port = 9333)

Add-Type -TypeDefinition @"
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class FlowWin {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h, int i, int v);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  const int GWL_EXSTYLE = -20, WS_EX_TOOLWINDOW = 0x80, WS_EX_APPWINDOW = 0x40000;
  public static int Apply(uint[] pids, bool hide) {
    var set = new HashSet<uint>(pids); int n = 0;
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (!set.Contains(pid) || !IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero) return true; // top-level, own windows only
      var c = new StringBuilder(64); GetClassName(h, c, 64);
      if (c.ToString() != "Chrome_WidgetWin_1") return true;
      int ex = GetWindowLong(h, GWL_EXSTYLE);
      int want = hide ? (ex | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW : (ex & ~WS_EX_TOOLWINDOW) | WS_EX_APPWINDOW;
      if (want != ex) { ShowWindow(h, 0); SetWindowLong(h, GWL_EXSTYLE, want); ShowWindow(h, hide ? 4 : 5); n++; }
      return true;
    }, IntPtr.Zero);
    return n;
  }
}
"@

# Chrome's browser process is the one started with this debugging port; it owns the windows.
$pids = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*--remote-debugging-port=$Port*" -and $_.CommandLine -notlike "*--type=*" } | ForEach-Object { [uint32]$_.ProcessId })
if (-not $pids.Count) { "no-chrome"; exit 0 }
[FlowWin]::Apply($pids, $Mode -eq "hide")
