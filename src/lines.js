/* What the robot says. Nib (the network) only picks the kind of remark; the words come from here.
 * Override any list with the `lines` option, and add your own remarks about things on your page with
 * the `about` option (see the README). In any line, {name} becomes the robot's name, {n} the number
 * of weights in its network, and in `link` lines {text} becomes the link's text. */

export const LINES = {
  // the five kinds of remark Nib chooses between
  greet: ['Oh, hello!', 'Hi there. Welcome in.', 'A visitor! Hello.', 'Hello. Have a look around.',
    'Hi! {name} here. I was hoping someone would come.', 'Oh! You startled me. Hello.', 'Hello, human. Nice cursor.'],
  muse: ['Quiet in here. I like it.', 'I wonder what gets built next.', 'Somebody made all of this. By hand, I think.',
    'I think in {n} numbers. It is enough.', 'My mind is called Nib. Small, but sharp.',
    'I live at the bottom of the page. Nice view.', 'I read every heading. Twice.',
    'Nothing I think leaves this page. I just watch, politely.', 'Some of these ideas are older than me.'],
  joke: ['Beep. That was a joke.', 'My favourite number is 10,240.', 'I would tell a UDP joke, but you might not get it.',
    'I tried to read a PDF once. Once.', 'I am not lazy. I am in idle mode.', 'There are 10 kinds of robots. I forget the other one.',
    'I asked my network for a joke. It said walk.', 'My other body is a toaster.'],
  invite: ['Click me. I jump.', 'Drag me somewhere. I don\'t mind.', 'Have a look around. I\'ll follow.',
    'Scroll down. There might be more.', 'Pick something. Anything.', 'Select some text. I will read along.'],
  wake: ['Oh! I was just resting my eyes.', 'Huh? I am awake. Totally awake.', 'Zz... oh, hello again.', 'Back online.'],

  // when it looks at a thing, by kind ({text} is the link's text)
  link: ['{text}. Worth a click.', 'That way to {text}.', '{text}? Go on.'],
  figure: ['A picture! I like this one.', 'Nice figure.', 'Worth a closer look.'],
  pre: ['Code. I can almost read it.', 'Some code. Neat.', 'I speak a little JavaScript.'],
  table: ['A table. Rows of truth.', 'Numbers in neat rows.', 'I love a good table.'],
  // when it looks at what the visitor selected or clicked
  selected: ['Good bit to highlight.', 'I would underline that too.', 'Copying that? Good choice.', 'That line is a keeper.'],
  clicked: ['Good pick.', 'Ooh, you clicked that.', 'Let us see what is in there.'],
  // Nib HD pointing out something close to what the visitor has been reading
  suggest: ['You might like this one.', 'This one is your kind of thing.', 'Going by what you read: this.', 'Related to what you picked.'],

  // the body's own reactions
  poke: ['Hey!', 'Boing.', 'Beep boop.', 'Again!', 'That tickles.'],
  carried: ['Whoa!', 'Put me down!', 'I can see my house.', 'Wheee.'],
  landed: ['Oof.', 'Ta-da.', 'Systems normal.'],
  // what it says when its mind is dice
  dice: ['Just strolling.', 'My mind is dice for now.', 'Rolling dice. Wish me luck.', 'Nice page. Very tidy.',
    'Reading over your shoulder.', 'I like this bit.', 'Beep. That was a joke.']
};

// Remarks about headings, matched on their text (first match wins). Links and buttons are left out,
// so a menu link called "About" doesn't get a remark meant for an About section.
export const ABOUT = [
  [/introduction|getting started|overview|^\d*intro$/i, ['A good place to start.', 'Start here. I did.']],
  [/how it works|under the hood/i, ['Here is the clever part.', 'Read this bit slowly.']],
  [/install|set ?up|quick ?start/i, ['A few steps. That is it.', 'Copy, paste, done. Hopefully.']],
  [/example|demo/i, ['A demo! Like me.', 'Examples are the best docs.']],
  [/results|benchmark|performance/i, ['Numbers! My favourite.', 'Let us see how it did.']],
  [/limit|caveat|known issues/i, ['Honest limits. Good.', 'Every tool has limits. Even me.']],
  [/features/i, ['Features! Bullet points! Joy.', 'All the good bits, listed.']],
  [/faq|questions/i, ['Questions. I have a few too.', 'Someone asked. Someone answered.']],
  [/pricing|plans/i, ['I cost nothing. Just saying.', 'Numbers with currency signs.']],
  [/contact|get in touch/i, ['Say hello. I did.', 'There are humans behind this.']],
  [/^\d*about/i, ['The story behind it all.', 'Who made this? Let us see.']],
  [/footnotes|references|^\d*notes$/i, ['The fine print lives down here.', 'The fine print.']],
  [/related|see also|similar/i, ['More like this. Follow me.', 'Related things. Handy.']],
  [/changelog|release notes|what.s new/i, ['New things! Shiny.', 'Changes get written down. Good habit.']],
  [/licen[cs]e/i, ['I read the licence. Mostly.', 'The legal bit. Important.']],
  [/robot|\bnib\b/i, ['Is that about me?', 'Robots! My people.']]
];
