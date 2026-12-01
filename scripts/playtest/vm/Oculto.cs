using System;
using System.Diagnostics;

// Oculto: arranca un programa de consola sin que su ventana aparezca en el
// escritorio (ensuciaría las capturas de la prueba). Lo usan las dos tareas
// programadas de la máquina.
//
//   Oculto.exe <programa> [argumentos...]
//
// Compilar: csc /nologo /target:winexe /out:Oculto.exe Oculto.cs
static class Oculto
{
    static int Main(string[] args)
    {
        if (args.Length == 0) return 2;
        string line = Environment.CommandLine;
        // Lo que sigue al nombre de este ejecutable, tal cual llegó.
        int cut = line.StartsWith("\"") ? line.IndexOf('"', 1) + 1 : line.IndexOf(' ');
        string rest = cut > 0 && cut < line.Length ? line.Substring(cut).TrimStart() : "";
        string file = args[0];
        string arguments = rest.StartsWith("\"")
            ? rest.Substring(Math.Min(rest.Length, rest.IndexOf('"', 1) + 1)).TrimStart()
            : (rest.IndexOf(' ') >= 0 ? rest.Substring(rest.IndexOf(' ') + 1) : "");

        ProcessStartInfo info = new ProcessStartInfo(file, arguments);
        info.UseShellExecute = false;
        info.CreateNoWindow = true;
        Process child = Process.Start(info);
        child.WaitForExit();
        return child.ExitCode;
    }
}
