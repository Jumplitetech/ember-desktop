<p align="center"><img src="client/public/assets/ember.svg" width="160" alt="Ember, a flame"></p>

# Ember

Ember is a voice assistant for a Windows PC, made by JumpLite Tech. Talk to your PC, or type. Every request and reply stays visible, and Claude Code does the work.

Ember shows itself as a fire that moves with its voice. You can switch to Ember's avatar, or use your own picture.

## Use it
1. Open Ember.
2. Type in the box at the bottom, or press **Talk**, or Ctrl + Alt + J in any program. Speak normally, no key to hold. Press again to stop listening.
3. When something needs your OK, a yellow card shows exactly what. Press Allow, or say yes. Commands and connected accounts always need a press.
4. Say "stop", press Stop, or press Escape twice to end the work.
5. Ctrl + Alt + K brings the window to the front.

## The fire, the avatar, or your own picture
Choose in **Settings**, **How Ember looks**.
The fire is orange and moves with the voice while Ember speaks, blue at work, gold when it needs an answer, and low coals at rest. Press it to start or stop listening.

<img src="client/src/pages/Conversation/components/AudioVisualizer/ember.jpg" width="220" alt="Ember's avatar, a character made with AI">

*Ember's avatar is a character made with AI.* **Ember's avatar** moves on your PC: the mouth follows the loudness and pitch of the voice, not the exact words, the eyes blink and look around, and it nods while you talk.

To use a picture: **My own picture**, **Choose a picture**. Ember keeps a square copy in `data/avatar.png` on your PC, which git ignores. A ring around it has the colour of what is going on and glows with the voice. The picture itself does not move. Use a picture you have the right to use, and say so if it was made with AI.

## Set it up
Made on one Windows 11 PC (GTX 1070 8 GB, 16 GB memory) and not yet tried on another. There is no installer yet. It needs:
- [localdive](https://github.com/EschatiaLabs/localdive) 0.2.5 with voice, plus PySide6 and sherpa-onnx in the same Python.
- [Claude Code](https://claude.com/claude-code), signed in with your own account.
- speech.cpp 0.20.1, with `Qwen3-TTS-12Hz-0.6B-CustomVoice-Q8_0.gguf` and a `parakeet` folder in its `models`.
- Piper `en_US-amy-medium` in `voices/vits-piper-en_US-amy-medium` and eSpeak NG in `voices/espeak`.
- FFmpeg, for the Videos page.
- Ollama with the models named in `engine/brain.py`, only for when Claude is away.

Then:
1. Copy `ember.example.json` to `ember.json` and fill in your folders and a line about yourself. Empty values are looked up on your PC.
2. Fill in `ember/CLAUDE.md` if you want the office skills (morning brief, email drafts, client tracking, social post drafts).
3. In `engine/autonomy.py`, set `INSIDE` to your own email domain. It decides which addresses count as inside your organization.
4. Start it with the Python that has localdive: `python -X utf8 engine/app.py`. `tools/shortcut.ps1` makes a desktop shortcut.

The window is already built in `client/dist`. After a change in `client/src`, run `npm ci` and `npm run build` in `client`.

## Full autonomy
Off is the normal state: Ember asks. On means Ember finishes the task without asking. Use the switch at the top right, `/autonomy on`, `/autonomy on 2h`, `/autonomy off`, or your voice. It ends after 4 hours unless you give a time. Spending money, deleting for good, password or security changes, and sending confidential information outside the organization are skipped even then. This is checked by names and words, and no check of this kind catches everything.

## When Claude is not there
At a usage limit, without internet or not signed in, Ember says so and switches to a small local model. Every new request tries Claude first.

## Privacy
- Speech recognition and the voice run on your PC. No sound leaves it.
- The text of a request goes to Claude through your own account. If you let Ember look at the screen, that picture goes to Claude too.
- The conversation is kept in `data/history.jsonl`. "New conversation" deletes it.

## Parts
- `client`: the window, adapted from the client of NVIDIA PersonaPlex.
- `engine`: `app.py` window and settings, `config.py` your folders, `session.py` the live conversation, `brain.py` Claude Code and the local models, `voice.py` and `natural.py` voice and hearing, `autonomy.py` the switch, `attach.py` files in a message, `studio.py` the Videos page.
- `ember`: the office skills.
- `tests`: `fire.py`, `own_picture.py`, `look.py`, `attach.py`, `studio.py` and `autonomy.py` need no microphone and no Claude. The others use the real voice, microphone or Claude; the first line of each says which.

## License
`client` is under the MIT license in `client/LICENSE`. No license has been chosen yet for the other parts. Work by others is listed in `THIRD-PARTY.md`.
