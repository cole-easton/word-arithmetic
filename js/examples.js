// The examples: buttons on the demo, and what its boxes start with. Keyed by kind of space (word or sense).
const S=(w,n)=>`{${w}|${n}}`;
const EXAMPLES={
  word:{f:['germany + (rome - italy)','king - man + woman','paris - france + japan','walking - walked + swam','mean(cat, dog, horse)','sim(coffee, tea)','king + 0.5*unit(woman - man)','king + 1.5*unit(woman - man)','korat + dog - beagle','center(1, paris, berlin, madrid, banana)','μ','bank - μ','sim(the, μ)'],
        b:['spider, internet','eye, student','season, coil','tennis, judge','fish, river','milk, cow','violin, arrow','cave, baseball'],
        set:'paris, berlin, madrid, rome, vienna, banana',
        note:'Type a formula of words. It\'s evaluated on GloVe word vectors, and you get the closest words, scored by cosine similarity (1 = same direction).',plain:'GloVe word vectors. Results are the nearest words by cosine similarity.'},
  sense:{f:[S('bank','bank.n.01'),S('bank','depository_financial_institution.n.01'),`${S('pitcher','pitcher.n.02')} + ${S('water','water.n.01')}`,`${S('mouse','mouse.n.04')} + ${S('keyboard','keyboard.n.01')}`,
            `sim(${S('bank','bank.n.01')}, ${S('shore','shore.n.01')})`,`${S('germany','germany.n.01')} + ${S('rome','rome.n.01')} - ${S('italy','italy.n.01')}`,
            `${S('king','king.n.01')} - ${S('man','man.n.01')} + ${S('woman','woman.n.01')}`,`${S('king','king.n.10')} - ${S('chess','chess.n.02')} + ${S('checkers','checkers.n.01')}`,
            `mean(${S('dog','dog.n.01')}, ${S('cat','cat.n.01')}, ${S('horse','horse.n.01')})`],
        b:['river, money','hand, tree','violin, arrow','tennis, judge','eye, student','chess, bank','snow, ball','coffee, morning'],
        set:['paris.n.01','berlin.n.01','madrid.n.01','rome.n.01','vienna.n.01','banana.n.02'].map(n=>S(n.split('.')[0],n)).join(', '),
        note:'Every WordNet sense has its own vector, so "bank" the riverside and "bank" the institution are different points. Type a word and pick a sense to make a bubble.',plain:'LMMS word-sense vectors: one point per WordNet sense.'}
};
// More Bridge clues, per vector space, for which the anchor t matters: on the ring, the first pair has a boundary that spirals from
// one flat end to the other, the second a boundary that ends on the hole.
const B_EX_T={word:['sun, teacher','forest, knight'],nb:['storm, table','fire, poem'],sense:['baseball, queen','hat, glass']};
const AX_EX_S=[
  ['Bank senses: river ↔ money',S('river','river.n.01'),S('money','money.n.01'),'','',[['bank','bank.n.01'],['bank','depository_financial_institution.n.01'],['bank','bank.n.06'],['bank','savings_bank.n.02'],['shore','shore.n.01'],['riverbank','riverbank.n.01'],['sandbank','sandbank.n.01'],['loan','loan.n.01'],['deposit','deposit.n.04'],['vault','vault.n.02'],['current','current.n.02'],['teller','teller.n.03']].map(([w,n])=>S(w,n)).join(', ')],
  ['Jobs: feminine ↔ masculine',S('woman','woman.n.01')+', '+S('girl','girl.n.01'),S('man','man.n.01')+', '+S('boy','male_child.n.01'),'','',[['nurse','nurse.n.01'],['doctor','doctor.n.01'],['engineer','engineer.n.01'],['teacher','teacher.n.01'],['secretary','secretary.n.02'],['chief_executive_officer','chief_executive_officer.n.01'],['janitor','janitor.n.01'],['lawyer','lawyer.n.01'],['librarian','librarian.n.01'],['programmer','programmer.n.01'],['farmer','farmer.n.01'],['dancer','dancer.n.01']].map(([w,n])=>S(w,n)).join(', ')],
  ['Animals: size × wildness',S('small','small.a.01'),S('large','large.a.01'),S('tame','tame.s.01'),S('wild','wild.a.01'),[['lion','lion.n.01'],['mouse','mouse.n.01'],['elephant','elephant.n.01'],['cat','cat.n.01'],['dog','dog.n.01'],['wolf','wolf.n.01'],['horse','horse.n.01'],['rabbit','rabbit.n.01'],['bear','bear.n.01'],['hamster','hamster.n.01'],['tiger','tiger.n.02'],['cow','cow.n.01']].map(([w,n])=>S(w,n)).join(', ')]];
const G_EX={
  word:[['4 × 4','iron cheddar rook driver copper brie putter bishop tin wedge knight gouda wood zinc pawn feta',[4,8,12]],
    ['4 × 4','python jaguar london ford java puma paris honda ruby cougar tokyo toyota perl lynx berlin tesla',[4,8,12]],
    ['4 × 4','sage spring hearts oak mint summer clubs elm basil autumn spades birch thyme winter diamonds maple',[4,8,12]],
    ['Odd one out','london paris tokyo texas',[3]],
    ['Odd one out','whale dolphin shark seal',[3]]],
  sense:[['4 × 4','crane jack heron jeep stork forklift egret bulldozer salsa tango waltz polka mercury venus mars saturn',[4,8,12]],
    ['4 × 4','bass guitar salmon drum trout violin pike piano sword spear dagger axe mercury venus mars saturn',[4,8,12]],
    ['Odd one out','whale dolphin shark seal',[3]]]};
const P_EX={word:[['caterpillar','butterfly'],['kitten','tiger'],['hot','cold'],['pencil','skyscraper'],['cat','computer']],
  sense:[['caterpillar','butterfly'],['kitten','tiger'],['seed','tree'],['king','peasant']]};
const S_EX={
  word:[{label:'Royal, neither male nor female',vars:[['x','word']],rows:[['max','sim(x, king)'],['cond','sim(x, man) = sim(x, woman)']]},
    {label:'An analogy as an equation',vars:[['x','word']],rows:[['cond','king - man + x = queen']]},
    {label:'At right angles to μ',vars:[['x','word']],rows:[['cond','sim(μ, x) = 0']]},
    {label:'Between hot and cold',vars:[['x','word']],rows:[['max','sim(x, hot) + sim(x, cold)'],['cond','sim(x, hot) = sim(x, cold)']]},
    {label:'Recipe for a mule',vars:[['a','num'],['b','num']],rows:[['cond','a*donkey + b*horse = mule']]},
    {label:'A mix that adds to 1',vars:[['a','num'],['b','num']],rows:[['cond','a*donkey + b*horse = mule'],['cond','a + b = 1'],['cond','a >= 0'],['cond','b >= 0']]},
    {label:'Two words that make a mule',vars:[['x','word'],['y','word']],rows:[['cond','x + y = mule']]}],
  sense:[{label:'Royal, neither male nor female',vars:[['x','word']],rows:[['max',`sim(x, ${S('king','king.n.01')})`],['cond',`sim(x, ${S('man','man.n.01')}) = sim(x, ${S('woman','woman.n.01')})`]]},
    {label:'Recipe for a mule',vars:[['a','num'],['b','num']],rows:[['cond',`a*${S('donkey','domestic_ass.n.01')} + b*${S('horse','horse.n.01')} = ${S('mule','mule.n.01')}`]]},
    {label:'Close to both kinds of bank',vars:[['x','word']],rows:[['max',`sim(x, ${S('bank','bank.n.01')}) + sim(x, ${S('bank','depository_financial_institution.n.01')})`],['cond',`sim(x, ${S('bank','bank.n.01')}) = sim(x, ${S('bank','depository_financial_institution.n.01')})`]]}]};
const Q_EX={
  word:[['Citrus by gender words','sim(w, man - woman)','sim(w, he - she)','lemon, lime, orange, grapefruit, tangerine, mandarin, clementine, kumquat, pomelo, citron, yuzu, bergamot, satsuma'],
    ['Hot and cold','sim(w, hot)','sim(w, cold)','freezing, chilly, frigid, icy, cool, tepid, lukewarm, mild, warm, sweltering, scorching, boiling'],
    ['Parallelogram law','norm(w + tree)','norm(w - tree)','forest, oak, leaf, branch, garden, car, idea, lawyer, river, banana'],
    ['Generic or scientific','sim(w, μ)','sim(w, science)','the, but, because, experiment, theory, laboratory, physics, cake, sofa, molecule'],
    ['Pareto: hot but not cold','sim(w, hot)','sim(w, cold)','warm, boiling, scorching, sweltering, spicy, chili, popular, trendy',{par:true,d1:'max',d2:'min'}]],
  sense:[['Hot and cold',`sim(w, ${S('hot','hot.a.01')})`,`sim(w, ${S('cold','cold.a.01')})`,`${S('warm','warm.a.01')}, ${S('cool','cool.a.01')}, ${S('chilly','chilly.s.02')}, ${S('lukewarm','lukewarm.s.01')}, ${S('icy','arctic.s.02')}`]]};
function qSetEx(e){FQX.value=e[1];FQY.value=e[2];FQW.value=e[3];const o=e[4]||{};$('qpar').checked=!!o.par;$('qd1').value=o.d1||'max';$('qd2').value=o.d2||'max';$('qpool').value='all';runPlot()}
const AX_EX=[ // [label, left, right, bottom, top, words]
  ['Citrus: feminine ↔ masculine','woman, she, her, girl','man, he, his, boy','','','lemon, lime, orange, grapefruit, tangerine, mandarin, clementine, kumquat, pomelo, citron, yuzu, bergamot, satsuma'],
  ['Jobs: gender × wealth','woman, she, her, girl','man, he, his, boy','poor','rich','nurse, doctor, engineer, teacher, secretary, ceo, janitor, lawyer, librarian, programmer, farmer, dancer'],
  ['Animals: size × wildness','small','big','tame','wild','lion, mouse, elephant, cat, dog, wolf, horse, rabbit, bear, hamster, tiger, cow'],
  ['Temperature words','cold','hot','','','freezing, chilly, frigid, icy, cool, tepid, lukewarm, mild, warm, sweltering, scorching, boiling']];
const E_EX={word:[['Animals','mouse, cat, dog, wolf, horse, cow, elephant, lion, tiger, rabbit, hamster, bear, whale, shark, eagle, sparrow'],
    ['Fruits and cities','apple, banana, cherry, grape, mango, paris, london, tokyo, berlin, rome','sim'],
    ['Emotions','happy, sad, angry, calm, excited, bored, scared, proud, ashamed, grateful, jealous, lonely'],
    ['Jobs','nurse, doctor, engineer, teacher, secretary, ceo, janitor, lawyer, librarian, programmer, farmer, dancer']],
  sense:[['Animals',['dog.n.01','cat.n.01','mouse.n.01','horse.n.01','whale.n.02','shark.n.01','eagle.n.01','lion.n.01','cow.n.01','sparrow.n.01','hamster.n.01','wolf.n.01'].map(n=>S(n.split('.')[0],n)).join(', ')]]};
