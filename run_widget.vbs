Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = WScript.CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
WshShell.Run "pythonw widget.py", 0, False
