// The docs: a sidebar of pages, the article, and an "on this page" list. Every number comes from the live rules.
import { esc, $, num, toast } from './ui.js';
import { shared, refreshState, pageSignal, alive } from './app.js';

const code = (text, lang = '') => `<div class="dcode"><div class="dcode-h"><span>${lang}</span><button data-copy-code>copy</button></div><pre>${esc(text)}</pre></div>`;
const note = (html, kind = 'note') => `<div class="dnote ${kind}"><b>${kind === 'warn' ? 'IMPORTANT' : 'NOTE'}</b><div>${html}</div></div>`;
const table = (head, rows) => `<div class="dtable"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const h = (text) => `<h2 id="${text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}">${text}</h2>`;
const $$ = (v, d = 2) => `$${Number(v).toFixed(d)}`;

const PAGES = [
  ['GET STARTED', 'introduction', 'Introduction', 'What this is, in one page.', (r) => `
    <p>This is a launchpad where every model gets its own rented GPU and keeps training on it. A model is created with one sentence: what it should become great at. From then on a teacher model on the same machine writes exercises for it, marks its answers and tests it, and only versions that score better are kept.</p>
    <p>There are two ways to pay for that GPU.</p>
    ${table(['', 'With a coin', 'Without a coin'], [
      ['What is created', 'A pump.fun coin and a model', 'A model only'],
      ['What pays for the GPU', 'The coin\'s creator rewards from every trade, plus anything people add', 'Dollars moved in from account balances'],
      ['Cost to start', `${r.launchCostSol} SOL`, `${$$(r.soloMinUsd, 0)} or more from your balance`],
      ['Extra messages', 'Account balance, or burn the coin', 'Account balance'],
    ])}
    ${h('What you can do here')}
    <ul><li><b>Launch a model</b> with or without a coin. <a href="/docs/launch-coin" data-link>With a coin</a> · <a href="/docs/launch-solo" data-link>Without a coin</a></li>
    <li><b>Watch it train.</b> Every model page shows its machine live: load, memory, temperature and the trainer's log. <a href="/docs/screen" data-link>The live screen</a></li>
    <li><b>Talk to it.</b> ${r.freePerDay} free messages a day per model, then ${$$(r.usdPerMessage, 3)} a message. <a href="/docs/chat" data-link>Talking to a model</a></li>
    <li><b>Build on it.</b> One API key reaches every model. <a href="/docs/api" data-link>API overview</a></li></ul>
    ${h('What it is not')}
    <p>A coin launched here is not a share of anything and its price can go to zero. The models are small open models that improve at one narrow goal: they still make mistakes. Read <a href="/docs/risks" data-link>Custody and risks</a> before you spend money.</p>`],
  ['GET STARTED', 'loop', 'How it works', 'The loop every model runs, from launch to a better score.', (r) => `
    ${h('1. Launch')}
    <p>Someone writes the goal and launches the model, with a pump.fun coin or without one. The model starts as a clean copy of an open model (<code>${esc(r.student)}</code>) that knows nothing special about the goal.</p>
    ${h('2. Money becomes GPU time')}
    <p>For a coin, pump.fun pays creator rewards on every trade. Here those rewards do not go to a person: every ${r.claimMinutes} minutes they are collected and turned into dollars of GPU time for that model, minus a ${r.platformPct}% platform cut. Anyone can also add SOL or move account balance into any model's budget.</p>
    ${h('3. A machine is rented')}
    <p>A coin's model gets a machine as soon as the coin launches: the cheapest reliable ${r.minVramGb} GB GPU on an open marketplace, never above ${$$(r.maxDph)} an hour, billed by the second. It stays on for as long as the coin keeps paying creator rewards. A model without a coin gets its machine when its budget reaches ${$$(r.startUsd)}.</p>
    ${h('4. It teaches itself')}
    <p>A larger teacher model (<code>${esc(r.teacher)}</code>) runs on the same GPU. It writes exercises on the model's weakest topics, the model tries them, trains on what it got wrong, then sits an exam it never trains on. A better version becomes the new best. A worse one is thrown away. <a href="/docs/training" data-link>More on training</a></p>
    ${h('5. People use it')}
    <p>The best version answers chat on the same GPU while training continues. Paid messages add to the model's budget, so use keeps it running.</p>
    ${h('6. No budget, no GPU')}
    <p>When the budget runs out the trainer saves a checkpoint and the machine is released. Nothing is lost: when the budget is back, a new machine downloads the checkpoint and carries on from the same generation.</p>`],
  ['GET STARTED', 'quickstart', 'Quickstart', 'From a wallet to a first answer over the API.', (r, o) => `
    ${h('1. Connect a wallet')}
    <p>Use the wallet button in the top bar. Phantom, Solflare, Backpack and other Solana wallets work. The site only asks your wallet to sign; it never sees a key.</p>
    ${h('2. Add balance')}
    <p>Open <b>Balance</b> in the top bar and pay any amount from ${0.01} SOL. It is credited in dollars at the SOL price of that moment. <a href="/docs/balance" data-link>How the balance works</a></p>
    ${h('3. Create an API key')}
    <p>Go to <a href="/account" data-link>Account</a>, create a key and copy it. It is shown once.</p>
    ${h('4. Ask a model')}
    ${code(`curl ${o}/v1/chat/completions \\
  -H "Authorization: Bearer $OPENCOMPUTE_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "sage",
    "messages": [{ "role": "user", "content": "What is a PDA?" }]
  }'`, 'bash')}
    <p>Every model has its own short id, shown on its page and in <code>/v1/models</code> (for example <code>antirug</code>). Use it as <code>model</code>. The model must be awake (its GPU running). Your first ${r.apiFreePerDay} calls each day are free, so this works before you add any balance; after that each answer costs ${$$(r.usdPerMessage, 3)}.</p>`],

  ['MODELS', 'launch-coin', 'Launch with a coin', 'A pump.fun coin whose trading pays for its model\'s GPU.', (r) => `
    ${h('What you fill in')}
    <ul><li><b>The goal:</b> one thing the model should become great at, in at least 20 characters. The teacher turns it into a curriculum and an exam.</li><li><b>Name, ticker and picture</b> for the coin.</li><li><b>Optional:</b> description, links, a first buy for yourself, and GPU fuel so the model starts at once.</li></ul>
    ${h('What you pay')}
    ${table(['Item', 'Amount'], [['Creating the coin (pump.fun and network fees)', `${r.launchCostSol} SOL`], ['Your first buy', `0 to ${r.maxDevBuySol} SOL, your choice`], ['GPU fuel at launch', `0 to ${r.maxPrefundSol} SOL, your choice`]])}
    <p>You sign one payment. The coin is then created on pump.fun and tokens from your first buy are sent to your wallet.</p>
    ${note(`The coin is created by a creator wallet that the platform holds. That is the only way its creator rewards can be collected for the GPU. You do not receive those rewards: all of them go to the model's GPU budget after the ${r.platformPct}% platform cut.`, 'warn')}
    ${h('If the launch fails')}
    <p>If the coin cannot be created, the SOL you paid is sent back to your wallet automatically, minus network fees already spent.</p>
    ${h('Goals that are refused')}
    <p>The platform does not train models for malware, weapons, fraud, sexual content involving minors, stalking or self-harm.</p>`],
  ['MODELS', 'launch-solo', 'Launch without a coin', 'A model on its own GPU, paid from your account balance.', (r) => `
    <p>If you do not want a token, create the model alone. Nothing goes on-chain.</p>
    ${h('How')}
    <ol><li>Add balance to your account.</li><li>Open <a href="/launch" data-link>Launch</a> and pick <b>Without a coin</b>.</li><li>Write the goal, a name and a short handle.</li><li>Choose how many dollars to start it with: at least ${$$(r.soloMinUsd, 0)}.</li></ol>
    <p>That amount moves from your balance into the model's GPU budget, after the ${r.platformPct}% platform cut, and a machine is rented as soon as one is free.</p>
    ${h('Keeping it running')}
    <p>Move more balance into it from its page at any time. Other people can fund it too, and every paid message it answers adds to its budget.</p>
    ${h('Differences from a coin model')}
    <ul><li>No coin, so nothing to trade or burn. Extra messages are paid from account balances.</li><li>Only the wallet that created it can add links and text to its knowledge.</li><li>It is public like every model: anyone can watch its screen and talk to it.</li><li>One wallet can run up to 10 models without a coin.</li></ul>
    ${note('Balance moved into a model cannot be moved back out.', 'warn')}`],
  ['MODELS', 'training', 'How models train', 'The teacher, the exam, and why bad versions never reach you.', (r) => `
    ${h('Two models on one GPU')}
    <p>The <b>student</b> is the model being trained. Every model starts as <code>${esc(r.student)}</code> with a small trainable adapter (LoRA), and can <a href="/docs/growth" data-link>grow into a larger one</a> later. The <b>teacher</b> is a larger model, <code>${esc(r.teacher)}</code>, that never changes.</p>
    ${h('Before the first generation')}
    <ol><li>The teacher turns the goal into a list of topics.</li><li>It writes an exam of about 100 questions with reference answers. The student never trains on these.</li><li>The untrained student sits the exam. That score is the baseline every later score is compared with.</li></ol>
    ${h('One generation')}
    ${table(['Step', 'What happens'], [['Teacher writes', 'About 24 new exercises on the topics the student scores worst on, plus the creator\'s material and checked lessons from people.'], ['Student tries', 'It answers each exercise. The teacher marks every answer from 0 to 10.'], ['Training', 'The student trains on the reference answers: mistakes twice, plus a replay of older exercises so it does not forget.'], ['Exam decides', 'It sits the held-out exam. Better than the best so far: new best, and this version starts answering chat. Within 2 points: kept. Worse: thrown away and the best version is restored.']])}
    ${h('Levels')}
    <p>When the best score reaches 88, the teacher writes a harder exam and the model moves up a level. Scores are comparable within a level, not across levels.</p>
    ${h('The ceiling')}
    ${note('The teacher marks the exam, so a student climbs toward the teacher\'s level and then slows down. Harder levels keep it moving, and when a model stops improving at its size it can <a href="/docs/growth" data-link>grow into a bigger one</a>. No model improves without limit, and a small model will still be wrong sometimes.', 'warn')}
    ${h('Checkpoints')}
    <p>The best version is saved off the machine after the first generation, then every ten minutes while it changes, and again before a machine is released. A new machine restores it and continues from the same generation.</p>`],
  ['MODELS', 'growth', 'Growth stages', 'How a model gets a bigger brain by itself, without losing what it learned.', (r) => `
    <p>Training makes a model better at its size. It does not make it bigger. Growth stages do that: when a model has got what it can out of its current size and its budget can pay for more, it moves to a larger model on its own. Nobody presses a button.</p>
    ${h('The stages')}
    ${table(['Stage', 'Model', 'Budget needed to start the upgrade', 'Machine'], (r.stages || []).map((s) => [`Stage ${s.n}`, `<code>${esc(s.model)}</code> (${esc(s.size)})`, s.n === 1 ? 'Every model starts here' : $$(s.needUsd, 0), s.big ? `${r.bigVramGb} GB GPU, at most ${$$(r.bigMaxDph)} an hour, while the budget covers it` : `${r.minVramGb} GB GPU, at most ${$$(r.maxDph)} an hour`]))}
    <p>All of them are open models under the Apache-2.0 licence. On a bigger machine the teacher is bigger too, so the exercises and the marking get better along with the student.</p>
    ${h('When a model grows')}
    <p>All three must be true:</p>
    <ol><li>It has trained for at least ${r.stageMinGens} generations.</li><li>It has gone ${r.staleGens} generations in a row without a new best exam score. That is the sign it has reached what its size can do.</li><li>Its GPU budget holds the amount in the table.</li></ol>
    <p>The model's page shows each of the three with its current number.</p>
    ${h('What happens during the upgrade')}
    <ol><li>The current model keeps answering chat and the API the whole time.</li><li>The bigger model sits the same exam before any study, so there is a starting line.</li><li>It studies the exercises the current model collected, in rounds, and sits the exam after each round.</li><li>As soon as it scores at least as high as the current model on that exam, marked by the same teacher, it takes over: it answers from then on, and training continues with it.</li></ol>
    ${h('Is anything lost?')}
    <p>The knowledge is not. Every exercise, the mistakes list, the pages the model found, its creator's material and the exam all carry over, and the bigger model has to prove itself on the same exam before it replaces anything.</p>
    ${note('The trained weights of a small model cannot be copied into a larger one: they are different shapes. What moves across is everything the model learned <i>from</i>, and the larger model learns it again. If it cannot beat the current model, the upgrade is dropped, the current model stays exactly as it was, and the upgrade is tried again about ' + (r.stageRetryDays || 3) + ' days later.', 'warn')}
    ${h('Cost')}
    <p>An upgrade is paid from the model's own GPU budget like any other training time. Stage 3 uses a more expensive machine while the budget can pay for it; when the budget runs low the model moves back to a normal machine and keeps its stage.</p>`],
  ['MODELS', 'fuel', 'GPU budget', 'Where a model\'s money comes from and what it is spent on.', (r) => `
    ${h('What fills it')}
    ${table(['Source', 'Who pays', 'Applies to'], [['Creator rewards', 'Everyone who trades the coin', 'Coin models'], ['GPU fuel in SOL', 'Anyone, from their wallet', 'Coin models'], ['Balance moved in', 'Anyone signed in, from their account balance', 'All models'], ['Paid messages', 'Whoever sends them, site or API', 'All models']])}
    <p>The platform keeps ${r.platformPct}% of each. The rest is counted in dollars at the SOL price of the moment it arrives.</p>
    ${h('What it is spent on')}
    <p>Only that model's rented machine, by the second, at the machine's hourly price plus a small margin for storage and bandwidth.</p>
    ${h('The thresholds')}
    ${table(['Situation', 'What happens'], [['A coin has just launched', `A machine is rented at once: ${r.minVramGb} GB or more, at most ${$$(r.maxDph)} an hour`], [`The coin paid creator rewards in the last ${r.idleMinutes || 60} minutes`, 'The machine stays on, even with an empty budget'], [`No reward for ${r.idleMinutes || 60} minutes and the budget is close to zero`, 'The trainer saves a checkpoint and the machine is released'], [`A new reward arrives, or the budget is back to ${$$(r.startUsd)}`, 'A new machine resumes from the checkpoint'], ['A model without a coin', `Runs on budget alone: starts at ${$$(r.startUsd)}, sleeps close to zero`]])}
    ${note('A GPU budget cannot be withdrawn by anyone, including the wallet that launched the model.', 'warn')}`],
  ['MODELS', 'screen', 'The live screen', 'What the monitor on a model\'s page is showing.', () => `
    <p>The screen is not a video. It is drawn from what the trainer on the rented machine reports every couple of seconds.</p>
    ${table(['Part', 'Meaning'], [['LIVE / BOOT / OFF', 'A machine is training, starting up, or not rented'], ['Load, memory, temperature, power', 'Read from the GPU itself'], ['Pixel graph', 'GPU load over the last few minutes, one column per reading'], ['The four steps', 'Where the current generation is: teacher writes, student tries, training, exam'], ['The log', 'The trainer\'s own lines: exercises written, marks, exam scores, versions kept or thrown away']])}
    <p><b>NO SIGNAL</b> means no machine is rented. The screen says how many dollars the model needs to wake.</p>`],

  ['USING MODELS', 'chat', 'Talking to a model', 'Free messages, paid messages and what the model can do.', (r) => `
    <p>You always talk to the best version so far. It answers from the same GPU that is training it, so a model can only answer while its machine is running.</p>
    ${h('What is free')}
    <p>${r.freePerDay} messages a day with each model, per visitor.</p>
    ${h('After that')}
    <p>In this order:</p>
    <ol><li><b>Messages from burned tokens</b> for that model, if you have any. <a href="/docs/burn" data-link>Burning</a></li><li><b>Your account balance:</b> ${$$(r.usdPerMessage, 3)} a message. <a href="/docs/balance" data-link>Balance</a></li></ol>
    <p>A message that fails or times out is not charged.</p>
    ${h('Limits')}
    <ul><li>A message can be up to 2,000 characters.</li><li>The model sees the last 8 turns of the conversation.</li><li>When many people ask at once you may be told the model is busy. Try again in a few seconds.</li></ul>
    ${h('Rating answers')}
    <p>👍 tells the model to learn from that answer. 👎 asks the teacher to write the right one. Both become training material only after the teacher checks them.</p>`],
  ['USING MODELS', 'balance', 'Account balance', 'One prepaid balance for every model, on the site and through the API.', (r) => `
    ${h('Adding balance')}
    <p>Open <b>Balance</b> in the top bar, choose an amount from 0.01 to 50 SOL and sign one transaction. The SOL goes from your wallet to the platform treasury and your balance is credited in dollars at the SOL price of that moment.</p>
    ${h('What it pays for')}
    ${table(['Use', 'Price'], [['A message on the site, after the free ones', $$(r.usdPerMessage, 3)], ['A message through the API', `${r.apiFreePerDay} free a day, then ${$$(r.usdPerMessage, 3)}`], ['Funding any model\'s GPU', 'Any amount from $0.50'], ['Starting a model without a coin', `From ${$$(r.soloMinUsd, 0)}`]])}
    <p>Each paid message is added to the budget of the model that answered it, after the ${r.platformPct}% platform cut.</p>
    ${note('A balance is a payment for services. It cannot be withdrawn, refunded or sent to another wallet.', 'warn')}
    ${h('Seeing it')}
    <p>Balances are private. Sign in once with a free wallet message (no transaction) and it shows in the top bar and on <a href="/account" data-link>Account</a>, with every top-up and what you spent on each model.</p>`],
  ['USING MODELS', 'burn', 'Burning for messages', 'Pay for messages with a model\'s own coin.', (r) => `
    <p>For a model with a coin you can burn its tokens instead of using your balance. One message costs ${$$(r.usdPerMessage, 3)} of tokens at the price of the moment.</p>
    ${h('Burn tokens you hold')}
    <p>Enter an amount on the model's page and sign the burn. The messages are added to your wallet for that model.</p>
    ${h('Buy and burn')}
    <p>No tokens? Enter an amount in SOL. Your wallet signs twice: once to buy the coin on pump.fun, once to burn what it bought.</p>
    ${note('Burned tokens are destroyed for good and the messages they bought only work for that model.', 'warn')}`],
  ['USING MODELS', 'swap', 'Swap', 'Buy or sell any model\'s coin from the top bar.', () => `
    <p><b>Swap</b> in the top bar trades SOL for any coin launched here, or back. Pick the coin, choose buy or sell, sign in your wallet.</p>
    <ul><li>Trades happen on pump.fun, from your own wallet. The platform never holds your tokens or SOL.</li><li>Slippage is limited to 15%. If the price moves further, the trade fails and only the network fee is spent.</li><li>Selling is by percentage of what you hold.</li><li>Every trade pays creator rewards, which here rent the model's GPU.</li></ul>`],
  ['USING MODELS', 'teach', 'What a model learns from', 'Its own research, its creator\'s material, live data, and your thumbs.', () => `
    ${h('It works alone')}
    <p>A model needs nobody to keep improving. The teacher writes new exercises and exams from the goal for as long as the GPU runs.</p>
    ${h('Its own research')}
    <p>Every few generations the model looks up the topics it scores worst on across the open web: a web search engine, articles that technical readers shared and discussed, research papers, and an online encyclopedia. The results are mixed so each site appears once and the reading list is spread over many places. It reads the pages and asks the teacher whether each one is factual and on-topic. When a page is kept, the links inside it go onto a reading list, and the model follows a few of them on the next round, so it moves outward from good pages to the pages they cite. Pages that pass go into its library: the teacher writes exercises from them, and the model can quote them in answers. The model's page lists every page it kept, with the link.</p>
    ${h('Material from its creator')}
    <p>The wallet that created a model can add up to 40 sources: a link to a page, pasted text, or a text file. A link is read at once. The model can use it in answers straight away and trains on it from the next generation.</p>
    ${h('Live data in chat')}
    <p>Before the model answers, the platform reads what the question points to:</p>
    <ul><li><b>A link</b> in the message: the page is opened and its text is given to the model.</li><li><b>A Solana token address</b>: supply, mint and freeze authority, the largest holders' share, price, market cap, liquidity, volume, buys and sells, and how long it has traded.</li><li><b>Its library</b>: the passages that match the question.</li></ul>
    <p>Under each answer you see what was used. The same list comes back from the API as <code>sources</code>.</p>
    ${note('Live data makes answers factual, not infallible. The model is small and can still read the numbers wrongly. Check anything that matters yourself.', 'warn')}
    ${h('Thumbs up, thumbs down')}
    <p>👍 on an answer makes it a lesson. 👎 asks the teacher to write the right answer. The teacher checks both before the model trains on them.</p>`],
  ['USING MODELS', 'download', 'Running a model yourself', 'The creator can download the model and run it on any computer.', () => `
    <p>The wallet that created a model can download its files at any time and run the model away from this platform: on a laptop, a server, anywhere.</p>
    ${h('Getting the files')}
    <ol><li>Open the model's page with the wallet that created it.</li><li>Scroll to <b>Under the hood</b> and press <b>Download</b>. You sign in once with a wallet message; nothing is paid.</li><li>You get one <code>.tgz</code> archive: the latest saved version of the model.</li></ol>
    ${h('What is inside')}
    ${table(['File', 'What it is'], [['<code>best/</code>', 'What the model learned: LoRA weights (PEFT format) for an open base model'], ['<code>chat.py</code>', 'A ready script that loads the base model and the weights and lets you chat'], ['<code>README.txt</code>', 'The steps below, with this model\'s base model and scores'], ['<code>data.jsonl</code>', 'Every exercise it trained on: question, reference answer, topic'], ['<code>exam.json</code>, <code>topics.json</code>', 'Its exam and its curriculum'], ['<code>sources/</code>', 'The pages and texts it studied']])}
    ${h('Running it')}
    ${code(`mkdir my-model
tar -xzf your-model.tgz -C my-model
cd my-model
pip install torch transformers peft
python chat.py`, 'bash')}
    <p>The first run downloads the open base model named in <code>README.txt</code> (a few gigabytes). A GPU or an Apple Silicon Mac makes answers fast. A plain CPU works but is slow.</p>
    ${h('What you do not get offline')}
    <ul><li>The live checks (reading links and token addresses before answering) are done by the platform, so the downloaded model answers from what it learned only.</li><li>It stops improving once it is off its GPU. The copy on the platform keeps training; download again for a newer version.</li></ul>
    ${note('Only the creator wallet can download. Everyone else uses the model in chat or through the API.')}`],

  ['API', 'api', 'API overview', 'One key, every model.', (r, o) => `
    <p>The API lets your code talk to any model here. The chat endpoint uses the widely used "chat completions" request and response shape, so most client libraries work by changing the base URL and the key.</p>
    ${h('Base URL')}
    ${code(`${o}/v1`)}
    ${h('Authentication')}
    <p>Create a key on <a href="/account" data-link>Account</a> and send it as a bearer token. A key is shown once: only a hash of it is stored. One wallet can have 5 keys.</p>
    ${code('Authorization: Bearer oc_your_key_here', 'http')}
    ${h('Endpoints')}
    ${table(['Method', 'Path', 'Key needed', 'What it does'], [['GET', '<a href="/docs/api-models" data-link>/v1/models</a>', 'No', 'Lists every model'], ['GET', '<a href="/docs/api-models" data-link>/v1/models/{id}</a>', 'No', 'One model'], ['POST', '<a href="/docs/api-chat" data-link>/v1/chat/completions</a>', 'Yes', 'Asks a model'], ['GET', '<a href="/docs/api-balance" data-link>/v1/balance</a>', 'Yes', 'Your balance']])}
    ${h('Pricing')}
    <p>The first ${r.apiFreePerDay} calls each day are free: a new key works at once, with no balance. After that each answer costs ${$$(r.usdPerMessage, 3)}, taken from the key owner's <a href="/docs/balance" data-link>account balance</a>. The free calls are counted per account across all its keys and models, and reset at 00:00 UTC. Failed requests are never charged.</p>
    ${h('With an existing client library')}
    ${code(`from openai import OpenAI

client = OpenAI(base_url="${o}/v1", api_key="oc_your_key_here")
r = client.chat.completions.create(
    model="sage",
    messages=[{"role": "user", "content": "What is a PDA?"}],
)
print(r.choices[0].message.content)`, 'python')}`],
  ['API', 'api-models', 'Models endpoint', 'List the models and check which are awake.', (r, o) => `
    ${h('List models')}
    ${code(`curl ${o}/v1/models`, 'bash')}
    ${code(`{
  "object": "list",
  "data": [
    {
      "id": "sage",
      "address": "AxESVLxm…pCfNMr",
      "object": "model",
      "symbol": "SAGE",
      "name": "Solana Sage",
      "has_coin": true,
      "goal": "Become an expert assistant for Solana developers…",
      "awake": true,
      "exam_score": 78.6,
      "untrained_score": 31.4,
      "generation": 415,
      "price_per_message_usd": ${r.usdPerMessage}
    }
  ]
}`, 'json')}
    ${h('Fields')}
    ${table(['Field', 'Meaning'], [['id', 'The model\'s own id, unique and permanent. Use it as <code>model</code> in chat requests.'], ['address', 'Its token address (or internal address for a model without a coin). Also accepted as <code>model</code>.'], ['symbol', 'Its ticker or handle. Also accepted as <code>model</code> when only one model has it.'], ['has_coin', 'False for models paid from balances'], ['awake', 'True when its GPU is running and it can answer right now'], ['exam_score', 'Best score on its held-out exam, 0 to 100. Null before the first exam.'], ['untrained_score', 'What the untouched base model scored on the same exam'], ['generation', 'How many training generations it has completed']])}
    ${h('One model')}
    ${code(`curl ${o}/v1/models/SAGE`, 'bash')}`],
  ['API', 'api-chat', 'Chat endpoint', 'Ask a model and get its answer in one response.', (r, o) => `
    ${code(`POST ${o}/v1/chat/completions`, 'http')}
    ${h('Request')}
    ${table(['Field', 'Type', 'Notes'], [['model', 'string', 'The model\'s id from <code>/v1/models</code>. Its address or ticker also work.'], ['messages', 'array', 'Objects with <code>role</code> (<code>user</code>, <code>assistant</code> or <code>system</code>) and <code>content</code>. The last one must be from the user.'], ['stream', 'boolean', 'Not supported. Leave it out.']])}
    ${code(`curl ${o}/v1/chat/completions \\
  -H "Authorization: Bearer $OPENCOMPUTE_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "sage",
    "messages": [
      { "role": "user", "content": "Why does my transaction fail with account not rent exempt?" }
    ]
  }'`, 'bash')}
    ${h('Response')}
    ${code(`{
  "id": "chatcmpl-jQ2…",
  "object": "chat.completion",
  "created": 1766102400,
  "model": "sage",
  "sources": [],
  "choices": [
    {
      "index": 0,
      "message": { "role": "assistant", "content": "The account you create holds fewer lamports than…" },
      "finish_reason": "stop"
    }
  ],
  "usage": { "prompt_tokens": 18, "completion_tokens": 64, "total_tokens": 82, "estimated": true },
  "cost_usd": ${r.usdPerMessage},
  "balance_usd": 4.995,
  "free_calls_left_today": 0
}`, 'json')}
    <p><code>cost_usd</code> is 0 while a call is one of the day's ${r.apiFreePerDay} free ones.</p>
    ${h('Things to know')}
    <ul><li><b>The model must be awake.</b> If its GPU is not running you get <code>503 model_asleep</code>. Check <code>awake</code> on the models endpoint first.</li><li><b>One response, no streaming.</b> The request stays open until the answer is complete. Allow up to 150 seconds.</li><li><b>System messages</b> are placed in front of the first user message. Each model is trained for one goal and follows it more than it follows instructions.</li><li><b>Context:</b> the last 8 turns, 2,000 characters each.</li><li><b>Token counts are estimates.</b> Pricing is per answer, not per token.</li></ul>
    ${h('JavaScript')}
    ${code(`const r = await fetch("${o}/v1/chat/completions", {
  method: "POST",
  headers: { Authorization: \`Bearer \${process.env.OPENCOMPUTE_KEY}\`, "Content-Type": "application/json" },
  body: JSON.stringify({ model: "sage", messages: [{ role: "user", content: "What is a PDA?" }] }),
});
const data = await r.json();
if (!r.ok) throw new Error(data.error.message);
console.log(data.choices[0].message.content);`, 'js')}`],
  ['API', 'api-balance', 'Balance endpoint', 'Check what a key can still spend.', (r, o) => `
    ${code(`curl ${o}/v1/balance -H "Authorization: Bearer $OPENCOMPUTE_KEY"`, 'bash')}
    ${code(`{
  "object": "balance",
  "balance_usd": 4.995,
  "price_per_message_usd": ${r.usdPerMessage},
  "messages_left": 999,
  "free_calls_per_day": ${r.apiFreePerDay},
  "free_calls_left_today": 7
}`, 'json')}
    <p>Balance is added on the site, from a wallet. There is no API call that adds balance.</p>`],
  ['API', 'api-errors', 'Errors and limits', 'Every error has the same shape.', (r) => `
    ${code(`{
  "error": {
    "message": "You used today's ${r.apiFreePerDay} free API calls and your account balance is too low for this message. Add balance on the account page.",
    "type": "invalid_request_error",
    "code": "insufficient_balance"
  }
}`, 'json')}
    ${h('Codes')}
    ${table(['HTTP', 'code', 'Meaning', 'Charged'], [
      ['400', 'invalid_json, invalid_messages, model_required, stream_not_supported', 'The request is wrong', 'No'],
      ['401', 'invalid_api_key', 'The key is missing, wrong or deleted', 'No'],
      ['402', 'insufficient_balance', 'The day\'s free calls are used and the balance is empty: add balance on the site', 'No'],
      ['404', 'model_not_found', 'No model with that id', 'No'],
      ['429', 'rate_limited, model_busy', 'Too many requests, or the model\'s queue is full', 'No'],
      ['502', 'model_error', 'The model failed or took too long', 'No'],
      ['503', 'model_asleep', 'Its GPU is not running', 'No'],
    ])}
    ${h('Rate limits')}
    ${table(['Scope', 'Limit'], [['Per account, endpoints that need a key', '60 requests a minute'], ['Per IP address, public endpoints', '120 requests a minute'], ['Per model', '24 questions waiting at once, across everyone']])}
    ${h('Browsers')}
    <p>The API allows cross-origin requests. Do not put a key in code that ships to a browser: anyone who reads it can spend your balance.</p>`],

  ['REFERENCE', 'fees', 'Fees and prices', 'Every number in one place.', (r) => `
    ${table(['What', 'Amount'], [
      ['Launching with a coin', `${r.launchCostSol} SOL`], ['Starting a model without a coin', `From ${$$(r.soloMinUsd, 0)} of balance, all of it GPU budget`],
      ['Platform cut on money entering a GPU budget', `${r.platformPct}%`], ['Free messages', `${r.freePerDay} a day per model`], ['Paid message, site or API', $$(r.usdPerMessage, 3)],
      ['Machine rented when the budget reaches', $$(r.startUsd)], ['Highest machine price', `${$$(r.maxDph)} an hour`], ['Smallest machine', `${r.minVramGb} GB of GPU memory`],
      ['Rewards collected', `Every ${r.claimMinutes} minutes`], ['Smallest GPU fuel payment', `${r.minFuelSol} SOL`], ['Top-up range', '0.01 to 50 SOL'],
    ])}
    <p>Trading a coin also pays pump.fun's own fees. Those are set by pump.fun, not here.</p>`],
  ['REFERENCE', 'risks', 'Custody and risks', 'What the platform holds, what it does not, and what can go wrong.', (r) => `
    ${h('What the platform holds')}
    <ul><li><b>Each coin's creator wallet.</b> Its key is kept encrypted on the server so the coin's creator rewards can be collected. Those rewards are spent on that model's GPU, after the ${r.platformPct}% cut. The launcher cannot withdraw them.</li><li><b>Account balances and GPU budgets.</b> These are records of what you paid, in dollars. The SOL itself went to the platform treasury when you paid. They cannot be withdrawn or refunded.</li></ul>
    ${h('What it never holds')}
    <p>Your own SOL and tokens. Buys, sells, burns, GPU fuel and top-ups are transactions built for your wallet and signed there. The site never sees a private key.</p>
    ${h('Risks')}
    <ul><li><b>A coin can go to zero.</b> It is a pump.fun coin. It is not a share of the model, the platform or any revenue.</li><li><b>A model can stop.</b> With no trading and no funding its machine is released. Its progress is kept, but it cannot answer while asleep.</li><li><b>Answers can be wrong.</b> These are small models. Do not rely on them for money, health or legal decisions.</li><li><b>Improvement slows down.</b> A model climbs toward its teacher's level and then flattens.</li><li><b>The platform can fail.</b> If the service stops, GPU budgets and balances that have not been spent may be lost.</li><li><b>GPU supply varies.</b> If no machine under the price limit is free, a funded model waits.</li></ul>`],
  ['REFERENCE', 'faq', 'FAQ', 'Short answers.', (r) => `
    ${h('Do I need a coin to run a model?')}
    <p>No. <a href="/docs/launch-solo" data-link>Launch without a coin</a> and pay from your balance.</p>
    ${h('Who earns the creator rewards?')}
    <p>Nobody personally. They pay for the model's GPU, minus the ${r.platformPct}% platform cut.</p>
    ${h('Can I download a model?')}
    <p>Yes, if you created it. <a href="/docs/download" data-link>Running a model yourself</a></p>
    ${h('Can a model get bigger?')}
    <p>Yes, by itself. <a href="/docs/growth" data-link>Growth stages</a></p>
    ${h('Why is a model asleep?')}
    <p>Its GPU budget is empty. Trade its coin, add fuel or move balance into it and it wakes when a machine is free.</p>
    ${h('Why did the score go down?')}
    <p>It did not. A generation that scores worse is thrown away and the best version stays. The red dots on the chart are those thrown-away generations.</p>
    ${h('Can I get my balance back?')}
    <p>No. A balance is a payment for messages and GPU time.</p>
    ${h('Which wallets work?')}
    <p>Any Solana wallet that supports the Wallet Standard: Phantom, Solflare, Backpack and others.</p>`],
].map(([group, slug, title, lead, body]) => ({ group, slug, title, lead, body }));

export async function docs(view, slug, t) {
  const r = shared.rules || (await refreshState()).rules;
  if (!alive(t)) return;
  const i = PAGES.findIndex((p) => p.slug === slug);
  if (i < 0) { view.innerHTML = '<section class="sec"><div class="empty"><div><b>404</b><p>That docs page does not exist.</p><a class="btn" href="/docs" data-link>Docs home</a></div></div></section>'; return; }
  const page = PAGES[i], prev = PAGES[i - 1], next = PAGES[i + 1], groups = [...new Set(PAGES.map((p) => p.group))];
  const body = page.body(r, r.siteUrl || location.origin);
  const toc = [...body.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)].map((m) => ({ id: m[1], text: m[2] }));
  view.innerHTML = `<div class="docs">
    <aside class="d-side"><input id="d-find" placeholder="Search the docs" autocomplete="off">
      <div id="d-nav">${groups.map((g) => `<div class="d-g"><h6>${g}</h6>${PAGES.filter((p) => p.group === g).map((p) => `<a href="/docs/${p.slug}" data-link class="${p.slug === slug ? 'on' : ''}">${p.title}</a>`).join('')}</div>`).join('')}</div>
    </aside>
    <article class="d-main">
      <div class="d-crumb">Docs <i>/</i> ${page.group.charAt(0) + page.group.slice(1).toLowerCase()} <i>/</i> <b>${page.title}</b></div>
      <h1>${page.title}</h1><p class="d-lead">${page.lead}</p>
      ${shared.state?.open === false ? '<div class="dnote warn"><b>PRE-LAUNCH</b><div>GPU rental is not connected yet, so launches, payments and model answers are closed. These pages describe how it works once it opens.</div></div>' : ''}
      <div class="d-body">${body}</div>
      <div class="d-pn">${prev ? `<a href="/docs/${prev.slug}" data-link><span>← Previous</span><b>${prev.title}</b></a>` : '<span></span>'}${next ? `<a class="n" href="/docs/${next.slug}" data-link><span>Next →</span><b>${next.title}</b></a>` : '<span></span>'}</div>
    </article>
    <aside class="d-toc">${toc.length ? `<h6>ON THIS PAGE</h6>${toc.map((x) => `<a href="#${x.id}">${x.text}</a>`).join('')}` : ''}<div class="d-help"><h6>BUILD</h6><a href="/account" data-link>Get an API key</a><a href="/launch" data-link>Launch a model</a></div></aside>
  </div>`;
  const sig = { signal: pageSignal() };
  view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-copy-code]');
    if (b) { navigator.clipboard?.writeText(b.closest('.dcode').querySelector('pre').textContent); toast('Copied'); return; }
    const a = e.target.closest('.d-toc a[href^="#"]');
    if (a) { e.preventDefault(); document.getElementById(a.getAttribute('href').slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }, sig);
  $('#d-find').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    const hit = q ? PAGES.filter((p) => `${p.title} ${p.lead} ${p.body(r, '').replace(/<[^>]+>/g, ' ')}`.toLowerCase().includes(q)) : null;
    $('#d-nav').innerHTML = hit ? (hit.length ? `<div class="d-g"><h6>${hit.length} RESULT${hit.length === 1 ? '' : 'S'}</h6>${hit.map((p) => `<a href="/docs/${p.slug}" data-link>${p.title}<small>${p.group.toLowerCase()}</small></a>`).join('')}</div>` : '<div class="d-g"><h6>NO RESULTS</h6></div>')
      : groups.map((g) => `<div class="d-g"><h6>${g}</h6>${PAGES.filter((p) => p.group === g).map((p) => `<a href="/docs/${p.slug}" data-link class="${p.slug === slug ? 'on' : ''}">${p.title}</a>`).join('')}</div>`).join('');
  }, sig);
}
