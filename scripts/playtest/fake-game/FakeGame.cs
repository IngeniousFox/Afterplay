using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Windows.Forms;

// FakeGame: a stand-in for a real game, to test how Afterplay tracks play.
//
// Copy the .exe under any name into any folder and it is "a game". Options come
// from "<exe name>.ini" next to it (key=value per line) and from the command
// line (--key=value), which wins:
//
//   title=...           window title (default: the exe name)
//   exitAfter=N         closes itself cleanly after N seconds
//   crashAfter=N        dies after N seconds with an access-violation exit code
//   spawn=path          starts another exe (relative paths are from this folder)
//   spawnDelay=N        ... N seconds after starting
//   spawnArgs=...       ... with these arguments
//   exitAfterSpawn=1    ... and leaves right after (a launcher)
//   saveFile=path       a "save": a counter rewritten on every clean exit
//                       (environment variables such as %APPDATA% are expanded)
//   fullscreen=1        borderless, covering the screen
//   log=path            where start/stop lines go (default: "<exe name>.log")
//
// The log is the ground truth: real start and stop times in UTC, to compare
// with the session Afterplay recorded. A process that is killed cannot write
// its "stop" line, so once a second it also rewrites "<exe name>.alive" with
// the current time: after a kill, that file holds the last moment it lived.
//
// Build (C# 5, the compiler every Windows ships):
//   csc /nologo /target:winexe /out:FakeGame.exe FakeGame.cs
static class FakeGame
{
    static readonly Dictionary<string, string> Options =
        new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
    static string exePath;
    static DateTime startedAt;

    static void Parse(string raw)
    {
        string line = raw.Trim();
        if (line.Length == 0 || line.StartsWith("#")) return;
        int eq = line.IndexOf('=');
        if (eq < 0) { Options[line] = "1"; return; }
        Options[line.Substring(0, eq).Trim()] = line.Substring(eq + 1).Trim();
    }

    static string Opt(string key, string fallback)
    {
        string value;
        return Options.TryGetValue(key, out value) && value.Length > 0 ? value : fallback;
    }

    static double Seconds(string key)
    {
        double value;
        return double.TryParse(Opt(key, ""), NumberStyles.Float, CultureInfo.InvariantCulture, out value)
            ? value
            : -1;
    }

    static string Resolve(string path)
    {
        string expanded = Environment.ExpandEnvironmentVariables(path);
        return Path.IsPathRooted(expanded)
            ? expanded
            : Path.Combine(Path.GetDirectoryName(exePath), expanded);
    }

    static void Log(string what)
    {
        try
        {
            string file = Resolve(Opt("log", Path.GetFileNameWithoutExtension(exePath) + ".log"));
            File.AppendAllText(
                file,
                DateTime.UtcNow.ToString("o") + " " + what + " pid=" + Process.GetCurrentProcess().Id
                    + Environment.NewLine);
        }
        catch { }
    }

    static void Alive()
    {
        try
        {
            string file = Path.ChangeExtension(Resolve(Opt("log", Path.GetFileNameWithoutExtension(exePath) + ".log")), ".alive");
            File.WriteAllText(file, DateTime.UtcNow.ToString("o") + " pid=" + Process.GetCurrentProcess().Id);
        }
        catch { }
    }

    static void WriteSave()
    {
        string save = Opt("saveFile", "");
        if (save.Length == 0) return;
        try
        {
            string file = Resolve(save);
            Directory.CreateDirectory(Path.GetDirectoryName(file));
            int count = 0;
            if (File.Exists(file))
            {
                string[] lines = File.ReadAllLines(file);
                if (lines.Length > 0) int.TryParse(lines[0], out count);
            }
            File.WriteAllLines(file, new[] { (count + 1).ToString(), DateTime.UtcNow.ToString("o") });
        }
        catch { }
    }

    [STAThread]
    static int Main(string[] args)
    {
        exePath = Process.GetCurrentProcess().MainModule.FileName;
        startedAt = DateTime.UtcNow;

        string ini = Path.ChangeExtension(exePath, ".ini");
        if (File.Exists(ini)) foreach (string line in File.ReadAllLines(ini)) Parse(line);
        foreach (string arg in args) Parse(arg.TrimStart('-'));

        Log("start");

        string title = Opt("title", Path.GetFileNameWithoutExtension(exePath));
        Form form = new Form();
        form.Text = title;
        form.BackColor = Color.FromArgb(18, 20, 24);
        form.ForeColor = Color.FromArgb(230, 232, 236);
        form.ClientSize = new Size(640, 360);
        form.StartPosition = FormStartPosition.CenterScreen;
        if (Opt("fullscreen", "0") == "1")
        {
            form.FormBorderStyle = FormBorderStyle.None;
            form.WindowState = FormWindowState.Maximized;
        }

        Label name = new Label();
        name.Text = title;
        name.Font = new Font("Segoe UI", 22f, FontStyle.Bold);
        name.AutoSize = true;
        name.Location = new Point(28, 24);

        Label clock = new Label();
        clock.Font = new Font("Consolas", 14f);
        clock.AutoSize = true;
        clock.Location = new Point(30, 84);

        Label hint = new Label();
        hint.Text = "FakeGame: a stand-in process for testing. Close the window to stop playing.";
        hint.AutoSize = true;
        hint.Location = new Point(30, 124);

        form.Controls.Add(name);
        form.Controls.Add(clock);
        form.Controls.Add(hint);

        double exitAfter = Seconds("exitAfter");
        double crashAfter = Seconds("crashAfter");
        double spawnDelay = Math.Max(0, Seconds("spawnDelay"));
        string spawn = Opt("spawn", "");
        bool exitAfterSpawn = Opt("exitAfterSpawn", "0") == "1";
        bool spawned = spawn.Length == 0;
        double lastAlive = -1;

        Timer timer = new Timer();
        timer.Interval = 250;
        timer.Tick += delegate
        {
            double elapsed = (DateTime.UtcNow - startedAt).TotalSeconds;
            clock.Text = TimeSpan.FromSeconds(Math.Floor(elapsed)).ToString();
            if (elapsed - lastAlive >= 1 || elapsed < lastAlive)
            {
                lastAlive = elapsed;
                Alive();
            }

            if (!spawned && elapsed >= spawnDelay)
            {
                spawned = true;
                string child = Resolve(spawn);
                try
                {
                    ProcessStartInfo info = new ProcessStartInfo(child, Opt("spawnArgs", ""));
                    info.UseShellExecute = false;
                    info.WorkingDirectory = Path.GetDirectoryName(child);
                    Process.Start(info);
                    Log("spawned " + child);
                }
                catch (Exception error)
                {
                    Log("spawn failed " + error.Message);
                }
                if (exitAfterSpawn)
                {
                    Log("stop");
                    Environment.Exit(0);
                }
            }

            if (crashAfter >= 0 && elapsed >= crashAfter)
            {
                Log("crash");
                Environment.Exit(-1073741819);
            }
            if (exitAfter >= 0 && elapsed >= exitAfter) form.Close();
        };
        timer.Start();

        Application.Run(form);
        WriteSave();
        Log("stop");
        return 0;
    }
}
