# Record the Lie Detector demo with VHS:
#   vhs demo/demo.tape
#

Output demo/demo.gif
Set FontSize 18
Set Width 1200
Set Height 720
Set Padding 20
Set Shell "bash"
Set TypingSpeed 40ms
Set PlaybackSpeed 2

Type "cd examples/ts-demo"
Enter
Sleep 500ms

Type "node ../../dist/cli.js --all --lang ts"
Enter
Sleep 25s
