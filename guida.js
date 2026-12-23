/* Le mie spese: i testi della guida per collegare le banche. Per cambiare una spiegazione si cambia qui.
   I testi da copiare in Comandi stanno in logica.js (TESTI), perché l'app deve poter leggere quello che producono. */
(function(){
'use strict';
const T=Logica.TESTI;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NOMI={intesa:'Intesa Sanpaolo',poste:'Poste',revolut:'Revolut'};
const RETI={wallet:'Apple Pay',notifica:'Notifiche',sms:'SMS'};
// riquadro con il testo da copiare; le parole tra parentesi quadre sono evidenziate
const da=(testo,nome)=>`<div class="dacopiare"><code>${esc(testo).replace(/\[(Data formattata|Esercente|Importo|Titolo|Corpo|Contenuto|Testo codificato|Testo aggiornato)\]/g,'<mark>[$1]</mark>')}</code><button type="button" data-copia="${esc(testo)}">Copia ${nome||'il testo'}</button></div>`;
const passi=l=>`<ol class="passi">${l.map(x=>`<li>${x}</li>`).join('')}</ol>`;
const VARIA='<p class="nota">I nomi dei menu possono essere un po\' diversi sul tuo iPhone. Se non trovi una parola, cerca quella che le somiglia di più. Questa guida non è ancora stata provata su un iPhone vero.</p>';
const SOST='Le parole <mark>[tra parentesi]</mark> vanno sostituite: cancellane una, parentesi comprese, e al suo posto tocca la variabile con quel nome nella riga sopra la tastiera (oppure "Seleziona variabile").';
const FMT=(f,n)=>`Aggiungi l'azione <b>Formatta data</b>. La data è <b>Data corrente</b>. In "Formato data" scegli <b>Personalizzato</b>, cancella quello che c'è e incolla:${da(f,n)}`;
const APPEND=(f)=>`Aggiungi l'azione <b>Aggiungi al file di testo</b>. Il testo da aggiungere è <b>Testo</b>. Nel percorso del file incolla:${da(f,'il percorso')}<p>Al posto di <mark>[Data formattata]</mark> metti la variabile dell'ultima "Formatta data", quella con anno e mese.</p>`;

const RISERVATEZZA='Il registro è un file di testo nel tuo iCloud Drive. Il PIN protegge l\'app, non il registro: chi può aprire i tuoi file può leggerlo. Contiene negozi e importi. Se usi anche notifiche o SMS può contenere il saldo, se la banca lo scrive. Codici di sicurezza e cifre della carta vengono tolti prima, quando il comando li riconosce.';

const API={NOMI,RETI,RISERVATEZZA,
  prep(c){ return [ // una volta sola
    {k:'ios',t:'Che versione di iOS hai?',h:`<p>Sul tuo iPhone apri <b>Impostazioni → Generali → Info</b> e guarda "Versione iOS". Serve almeno iOS 17.</p>`},
    {k:'dati',t:'Porta qui le spese che hai già',h:`<p>Usavi già l'app da un'altra icona o da un altro indirizzo? Aprila, vai in Sicurezza (o Altro), tocca <b>Copia backup</b>. Poi incolla qui.</p><label for="g-bk" style="margin-top:12px">Copia di sicurezza</label><textarea id="g-bk" rows="3" placeholder="Incolla qui la copia"></textarea><div class="acts"><button type="button" data-g="ripristina">Ripristina</button></div>`,avanti:'Non ho spese da portare'},
    {k:'cartella',t:'Crea la cartella del registro',h:`<p>Il registro è dove l'iPhone scrive i pagamenti. Serve una cartella che lo contenga.</p>${passi([
      'Apri l\'app <b>File</b> dell\'iPhone, tocca <b>Sfoglia</b>, poi <b>iCloud Drive</b>.',
      'Entra nella cartella <b>Comandi</b> (può chiamarsi Shortcuts). Se non c\'è, apri una volta l\'app Comandi e riprova.',
      `Tieni premuto su un punto vuoto, scegli <b>Nuova cartella</b> e chiamala così, con la S maiuscola:${da('Spese','il nome')}`])}<p class="nota">${RISERVATEZZA}</p>`},
    {k:'icona',t:'Crea il comando "Spese"',h:`${c.locale?'<p class="avviso">Stai guardando l\'app su un computer di prova. Il tuo iPhone non può aprire questo indirizzo: crea il comando solo dopo aver pubblicato l\'app.</p>':''}<p>È il comando che legge il registro e apre l'app. Si crea una volta sola.</p>${passi([
      'Apri l\'app <b>Comandi</b>, tocca <b>+</b> in alto e chiama il comando <b>Spese</b>.',
      'Aggiungi l\'azione <b>Ottieni contenuto della cartella</b> e scegli la cartella <b>Spese</b> appena creata.',
      `Aggiungi l'azione <b>Filtra file</b>. Ordina per <b>Data ultima modifica</b>, <b>più recenti prima</b>. Accendi <b>Limita</b> e scrivi <b>${Logica.SOGLIE.fileLetti}</b>.`,
      'Aggiungi l\'azione <b>Ottieni testo dall\'input</b>.',
      'Aggiungi l\'azione <b>Combina testo</b>, con separatore <b>Nuove righe</b>.',
      'Aggiungi l\'azione <b>Codifica URL</b>. Deve dire "Codifica", non "Decodifica".',
      `Aggiungi l'azione <b>Testo</b> e incolla:${da(T.indirizzo(c.base,c.k),'il tuo indirizzo')}<p>Cancella <mark>[Testo codificato]</mark> e al suo posto metti la variabile <b>Testo codificato URL</b>. Il resto non va toccato. Contiene un codice tuo: non mandarlo a nessuno.</p>`,
      'Aggiungi l\'azione <b>Apri URL</b>. Deve prendere il <b>Testo</b> del punto sopra. Non usare "Mostra pagina web": tiene i dati separati.'])}${VARIA}`},
    {k:'iconaOk',t:'Metti l\'icona nella schermata Home',h:`${passi([
      'In Comandi tieni premuto il comando <b>Spese</b>, scegli <b>Condividi</b>, poi <b>Aggiungi alla schermata Home</b>.',
      'Se hai già un\'altra icona "Spese" di questa app, toglila: aprendo quella non vedresti le spese nuove.',
      'Tocca la nuova icona. La prima volta l\'iPhone chiede il permesso: scegli <b>Consenti sempre</b>.'])}<p style="margin-top:12px">Se tutto va bene si apre l'app e dice "Il registro parla con l'app". Il registro è ancora vuoto: se il comando si ferma con un errore, vai avanti lo stesso e riprova dopo il primo pagamento.</p><p style="margin-top:8px">D'ora in poi apri l'app sempre da questa icona.</p>`,avanti:'Vai alle banche'}
  ]},
  registra(){ return {k:'registra',t:'Crea il comando "Registra spesa"',h:`<p>Serve solo per notifiche e SMS. Scarta i codici di sicurezza e scrive il resto nel registro. Si crea una volta sola e vale per tutte le banche.</p>${passi([
      'In <b>Comandi</b> tocca <b>+</b> e chiama il comando <b>Registra spesa</b>.',
      `Aggiungi <b>Sostituisci testo</b>. Nel campo del testo metti <b>Input comando rapido</b> (Shortcut Input). Accendi <b>Espressione regolare</b>. Trova:${da(T.aCapo,'')}Sostituisci con:${da(T.aCapoCon,'')}`,
      `Aggiungi un altro <b>Sostituisci testo</b>, che prende il risultato del precedente. Accendi <b>Espressione regolare</b>. Trova:${da(T.carta,'')}Sostituisci con:${da(T.cartaCon,'')}`,
      `Aggiungi <b>Trova corrispondenza nel testo</b>, sullo stesso risultato, e incolla:${da(T.filtro,'il filtro')}`,
      'Aggiungi <b>Se</b>. Condizione: Corrispondenze <b>ha un valore</b> (has any value). Metti le prossime quattro azioni tra "Se" e "Altrimenti".',
      FMT(T.dataOra,'il formato'),
      `Aggiungi <b>Testo</b> e incolla:${da(T.riga)}<p>Al posto di <mark>[Testo aggiornato]</mark> metti il risultato del <b>secondo</b> "Sostituisci testo".</p>`,
      FMT(T.mese,'il formato'),
      APPEND(T.fileAvvisi)+'<p>Accendi <b>Crea nuova riga</b>, se c\'è.</p>'])}${VARIA}`}},
  rete(canale,b,c){
    const n=NOMI[b], prova={k:'prova',t:'Prova finale'};
    if(canale==='wallet') return [
      {k:'auto',t:`Crea l'automazione di ${n}`,h:passi([
        'Apri <b>Comandi</b>, tocca <b>Automazione</b> in basso, poi <b>+</b>.',
        'Cerca e scegli <b>Transazione</b> (può chiamarsi Wallet). Parte quando paghi avvicinando il telefono.',
        `In "Carta" lascia scelte <b>solo le carte di ${n}</b>. Le altre banche avranno la loro automazione.`,
        'Lascia tutte le categorie e tutti gli esercenti.',
        'Scegli <b>Esegui immediatamente</b>, così non chiede conferma. Tocca <b>Avanti</b>, poi <b>Nuovo comando rapido vuoto</b>.'])+`<p class="nota">La carta di ${n} deve essere già nell'app Wallet.</p>`+VARIA},
      {k:'riga',t:'Scrivi la riga del pagamento',h:'<p>Servono due azioni.</p>'+passi([
        FMT(T.dataOra,'il formato'),
        `Aggiungi l'azione <b>Testo</b> e incolla:${da(T.wallet(b),'la riga')}<p>${SOST}</p><p>Per Esercente e Importo: metti la variabile <b>Input comando rapido</b> (può chiamarsi Transazione), poi toccala e scegli <b>Esercente</b> (Merchant) o <b>Importo</b> (Amount). Le barre verticali restano dove sono.</p>`])},
      {k:'salva',t:'Salvala nel registro',h:'<p>Altre due azioni, sotto le prime.</p>'+passi([
        FMT(T.mese,'il formato'),
        APPEND(T.fileWallet(b)),
        'Controlla che ci sia <b>Crea nuova riga</b> e che sia acceso. Poi tocca <b>Fine</b>.'])+`<p style="margin-top:12px">In tutto sono quattro azioni: Formatta data, Testo, Formatta data, Aggiungi al file di testo.</p>`},
      prova];
    const due=(cosa)=>'<p>Due azioni.</p>'+passi([
        `Aggiungi l'azione <b>Testo</b> e incolla:${da(canale==='sms'?T.sms(b):T.notifica(b),'la riga')}<p>${SOST} ${cosa}</p>`,
        'Aggiungi l\'azione <b>Esegui comando rapido</b> e scegli <b>Registra spesa</b>. Apri le opzioni dell\'azione e come <b>Input</b> metti il <b>Testo</b> qui sopra. Poi tocca <b>Fine</b>.']);
    const reg=c.registra?[]:[API.registra()];
    if(canale==='notifica') return [
      {k:'accendi',t:`Accendi le notifiche di ${n}`,h:passi([
        `Apri <b>Impostazioni → Notifiche</b> e scegli l'app di ${n}. Le notifiche devono essere accese.`,
        `Guarda l'ultima notifica di un pagamento: l'importo si deve leggere. Se non si legge, cerca le notifiche dei pagamenti nelle impostazioni dell'app di ${n}.`])},
      ...reg,
      {k:'auto',t:'Crea l\'automazione delle notifiche',h:passi([
        'Apri <b>Comandi</b>, tocca <b>Automazione</b>, poi <b>+</b>.',
        'Cerca <b>notifica</b> e scegli "Quando ricevo una notifica". C\'è solo da iOS 27.',
        `Come app scegli quella di <b>${n}</b>. Non aggiungere altri filtri.`,
        'Scegli <b>Esegui immediatamente</b>, poi <b>Nuovo comando rapido vuoto</b>.'])+VARIA},
      {k:'due',t:'Aggiungi le due azioni',h:due('Titolo è la riga in grassetto della notifica, Corpo il testo sotto.')},
      prova];
    return [...reg,
      {k:'auto',t:`Crea l'automazione degli SMS di ${n}`,h:`<p>Solo se ${n} ti manda un SMS quando paghi.</p>`+passi([
        'Apri <b>Comandi</b>, tocca <b>Automazione</b>, poi <b>+</b> e scegli <b>Messaggio</b>.',
        `Come mittente scegli quello degli SMS di ${n}. Se non puoi sceglierlo, in "Il messaggio contiene" scrivi <b>EUR</b>.`,
        'Scegli <b>Esegui immediatamente</b>, poi <b>Nuovo comando rapido vuoto</b>.'])+VARIA},
      {k:'due',t:'Aggiungi le due azioni',h:due('Contenuto è il testo del messaggio: metti la variabile Input comando rapido e, se la tocchi, scegli Contenuto.')},
      prova];
  }
};
window.Guida=API;
})();
