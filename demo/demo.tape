# Record the Lie Detector demo with VHS:
#   vhs demo/demo.tape
#
# VHS is not installed in the build environment; this file is committed as a
# reproducible recording script, not as a generated GIF.

Output demo/demo.gif
Set FontSize 18
Set Width 1200
Set Height 720
Set Padding 20
Set Shell "bash"
Set TypingSpeed 60ms

Type "cd examples/ts-demo"
Enter
Sleep 500ms

Type "node ../../dist/cli.js --all --lang ts"
Enter
Sleep 25s
