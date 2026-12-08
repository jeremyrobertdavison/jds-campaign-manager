#!/usr/bin/env python3
"""Build JDCM's SRD 5.2.1 reference catalog from the supplied PDF (PyMuPDF).
Developer-only tool; no Python or network required by the application.
"""
import collections, hashlib, json, pathlib, re, sys, unicodedata, uuid
import fitz

SOURCE = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(__file__).resolve().parents[1] / 'src/shared/srd/catalog.generated.ts'
DOC = fitz.open(SOURCE)
assert len(DOC) == 364 and 'SRD 5.2.1' in DOC[0].get_text()
ATTR = ('This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.')
NS = uuid.UUID('a6e661f2-e7fb-5ca3-a697-a48698039d7a')
records = []

def clean(s):
    return unicodedata.normalize('NFC', s).replace('\u00ad','').replace('\u0002','').strip()

def blocks(page, column_order=False):
    page_obj=DOC[page-1]
    source=page_obj.get_text('dict')['blocks']
    if column_order:
        # Some PDF pages store right-column text before left-column text.
        source=sorted(source,key=lambda b:(0,b['bbox'][1],b['bbox'][0]) if page==85 and b['bbox'][1]<162 else (1+(b['bbox'][0]>=page_obj.rect.width/2),b['bbox'][1],b['bbox'][0]))
    for b in source:
        lines = b.get('lines', [])
        if not lines: continue
        texts = [clean(''.join(s['text'] for s in l['spans'])) for l in lines]
        s = lines[0]['spans'][0]
        if not texts or (round(s['size'],1)==11 and (texts[0].isdigit() or texts[0]=='System Reference Document 5.2.1')): continue
        yield lines, texts, round(s['size'],1), s['font']

# Keep typography and physical row geometry for the display representation.
# The original extracted text remains available for source reconciliation.
WORDSET=set(re.findall(r"[A-Za-z]+(?:-[A-Za-z]+)*", ' '.join(p.get_text() for p in DOC).lower()))
def reflow(parts):
    result=''
    for part in parts:
        part=clean(part).replace('\t',' ').strip()
        if not part: continue
        if result.endswith('-') and re.match(r'[a-z]',part):
            a=re.search(r'([A-Za-z]+)-$',result); b=re.match(r'([A-Za-z]+)',part)
            if a and b and (a[1]+b[1]).lower() in WORDSET and (a[1]+'-'+b[1]).lower() not in WORDSET:
                result=result[:-1]+part;continue
            result+=part
        else: result+=(' ' if result else '')+part
    return re.sub(r' +',' ',result)

def line_text(line): return clean(''.join(s['text'] for s in line['spans']))
def size_of(line): return round(line['spans'][0]['size'],1)
def font_of(line): return line['spans'][0]['font']
def cell_parts(lines,with_bounds=False):
    # A row is a source PDF block. Wrapped cell lines share the same x origin.
    cells=[]; anchors=[]; bounds=[]
    for l in lines:
        x=l['bbox'][0]; t=line_text(l)
        if not t: continue
        if anchors and abs(x-anchors[-1])<3: cells[-1].append(t);bounds[-1][1]=max(bounds[-1][1],l['bbox'][2])
        else: anchors.append(x);cells.append([t]);bounds.append([x,l['bbox'][2]])
    values=[reflow(c) for c in cells]
    return (values,bounds) if with_bounds else values

def core_row(lines):
    label=[];value=[]
    for l in lines:
        for s in l['spans']:
            (label if 'SemiBold' in s['font'] else value).append(s['text'])
    return [reflow(label),reflow(value)]

CLASS_EXTRA={'Barbarian':['Rages','Rage Damage','Weapon Mastery'],'Bard':['Bardic Die','Cantrips','Prepared Spells'],'Cleric':['Channel Divinity','Cantrips','Prepared Spells'],'Druid':['Wild Shape','Cantrips','Prepared Spells'],'Fighter':['Second Wind','Weapon Mastery'],'Monk':['Martial Arts','Focus Points','Unarmored Movement'],'Paladin':['Channel Divinity','Prepared Spells'],'Ranger':['Favored Enemy','Prepared Spells'],'Rogue':['Sneak Attack'],'Sorcerer':['Sorcery Points','Cantrips','Prepared Spells'],'Warlock':['Eldritch Invocations','Cantrips','Prepared Spells','Spell Slots','Slot Level'],'Wizard':['Cantrips','Prepared Spells']}

def format_layout(segments,kind,name):
    out=[]; prose=[]; tables=[]; table_header=[]; table_caption=''; mode=''; class_progress=False; header_groups=[]; row_groups=[]
    def emit_text(text,typ='paragraph',lead=None):
        if text: out.append(dict(type=typ,text=text,**({'lead':lead} if lead else {})))
    def flush_prose():
        if prose:
            text=reflow([line_text(l) for l in prose]); first=prose[0]['spans'][0]
            lead=''
            if 'Bold' in first['font'] and len(prose[0]['spans'])>1 and 'Bold' not in prose[0]['spans'][-1]['font']:
                lead=clean(''.join(s['text'] for s in prose[0]['spans'] if 'Bold' in s['font']))
                if not text.startswith(lead): lead=''
            emit_text(text,'paragraph',lead);prose.clear()
    def flush_table():
        nonlocal table_caption,mode,class_progress
        if tables or table_header:
            rows=tables.copy(); headers=table_header.copy()
            if class_progress:
                # Known progression columns follow the printed table's order.
                h=['Level','Proficiency Bonus','Class Features']+CLASS_EXTRA[name]
                slots=9 if name in ['Bard','Cleric','Druid','Sorcerer','Wizard'] else 5 if name in ['Paladin','Ranger'] else 0
                h += [f'Slot {n}' for n in range(1,slots+1)]
                if len(rows)==20 and all(len(r)==len(h) for r in rows): headers=[h]
            elif mode!='core' and rows and header_groups and len(headers)==1:
                # Some centered multi-line headers have different left edges.
                # Reassemble those using the centers of the actual data cells.
                counts=collections.Counter(map(len,rows)); width=counts.most_common(1)[0][0]
                if width>1 and len(headers[0])!=width and len(row_groups)==len(rows):
                    regular=[cell_parts(g,True)[1] for g,r in zip(row_groups,rows) if len(r)==width]
                    centers=[sum((a[i][0]+a[i][1])/2 for a in regular)/len(regular) for i in range(width)]
                    buckets=[[] for _ in centers]
                    for l in header_groups[0]:
                        center=(l['bbox'][0]+l['bbox'][2])/2
                        i=min(range(width),key=lambda j:abs(centers[j]-center));buckets[i].append(line_text(l))
                    if all(buckets):headers=[[reflow(b) for b in buckets]]
            # Explicitly checked source layouts for compact multi-line headers.
            known={'Teleportation Outcome':['Familiarity','Mishap','Similar Area','Off Target','On Target'],'Beast Shapes':['Druid Level','Known Forms','Max CR','Fly Speed'],'Creating Spell Slots':['Spell Slot Level','Sorcery Point Cost','Min. Sorcerer Level'],'Draconic Spells':['Sorcerer Level','Spells'],'XP Budget per Character':['Party’s Level','Low','Moderate','High']}
            if table_caption in known and rows and all(len(r)==len(known[table_caption]) for r in rows):headers=[known[table_caption]]
            # Continuation cells from split PDF blocks, checked against source pages.
            if table_caption=='Elven Lineages':
                for i,r in enumerate(rows[:-1]):
                    if r[0]=='High Elf' and len(r)==2 and rows[i+1]==['Detect Magic','Misty Step']:
                        r.extend(rows.pop(i+1));break
            if table_caption in ('Cover','Sample Fear DCs','Sample Mental Stress Effects'):
                expected=3 if table_caption!='Sample Fear DCs' else 2
                combined=[]
                for row in rows:
                    if combined and len(combined[-1])<expected and len(combined[-1])+len(row)==expected:combined[-1].extend(row)
                    else:combined.append(row)
                rows=combined
                if table_caption=='Cover':headers=[['Degree','Benefit to Target','Offered By …']]
            if table_caption=='Class Overview':
                rows=[['Barbarian','Battle',*r[1:]] if r[0]=='Barbarian Battle' else r for r in rows if r!=['Class','Likes ...','Primary Ability','Complexity']]
            if name=='Playing the Game / Character Creation — page 12' and headers==[['Minute','Hour','Day']]:headers=[['Pace','Minute','Hour','Day']];table_caption='Travel Pace'
            if kind=='magic-item' and headers and rows:
                if headers[0]==['Spell','Charge','Cost']:headers=[['Spell','Charge Cost']]
                elif headers[0]==['Spell','Charge','Cost','Spell','Charge','Cost']:headers=[['Spell','Charge Cost','Spell','Charge Cost']]
                if name=='Staff of the Magi':rows=[r for r in rows if r!=['Spell','Charge','Cost']]
                if name=='Staff of Healing' and len(rows[0])>2:rows[0]=[rows[0][0],reflow(rows[0][1:])]
                if name=='Ring of Shooting Stars':headers=[['Number of Spheres','Lightning Damage','Number of Spheres','Lightning Damage']]
                if name=='Mysterious Deck' and table_caption=='Mysterious Deck':headers=[['1d100 (13-Card Deck)','1d100 (22-Card Deck)','Card']]

            # If the extracted geometry is irregular, keep every cell readable
            # without falsely presenting the values under a different header.
            width=len(headers[0]) if headers else max((len(r) for r in rows),default=1)
            if name=='Staff of Fire' or table_caption in ('Object Armor Class','Sentient Item’s Alignment'):
                rows=[r+['']*(width-len(r)) for r in rows]
            irregular=any(len(r) not in (1,width) for r in headers+rows)
            out.append(dict(type='table',rows=headers+rows,headerRows=len(headers),**({'irregular':True} if irregular else {}),**({'caption':table_caption} if table_caption else {})))
        elif table_caption: emit_text(table_caption,'heading')
        tables.clear();table_header.clear();header_groups.clear();row_groups.clear();table_caption='';mode='';class_progress=False
    for group in segments:
        if not group:continue
        f=font_of(group[0]);z=size_of(group[0]);t=line_text(group[0])
        # Core trait tables have bold labels and regular values in separate spans.
        is_core=kind=='class' and z==9.2 and 'SemiBold' in f and mode=='core'
        if is_core:
            row=core_row(group)
            if all(row):tables.append(row);continue
        if z==10.5 and 'SemiBold' in f and len(group)==1:
            flush_prose();flush_table();table_caption=t
            if kind=='class' and t==f'Core {name} Traits':mode='core'
            elif kind=='class' and t==f'{name} Features':mode='table';class_progress=True
            continue
        # A monster's ability grid has its own compact layout and exact numbers.
        if kind=='creature' and z<=6.1 and 'GillSans' in f and 'MOD' in t:
            flush_prose();flush_table();flat=' '.join(line_text(l) for l in group)
            vals=re.findall(r'\b(Str|Dex|Con|Int|Wis|Cha)\s*(\d+)\s*([+−-]\s*\d+)\s*([+−-]?\s*\d+)',flat,re.I)
            if len(vals)==6:out.append(dict(type='table',caption='Ability Scores',headerRows=1,rows=[['Ability','Score','Modifier','Save']]+[[a.upper(),b,c.replace(' ',''),d.replace(' ','')] for a,b,c,d in vals]));continue
        # Gill Sans table rows and table headings (not spell metadata or prose).
        is_table='GillSans' in f and 9<=z<=10 and (len(group)>1 or mode=='table') and not (kind=='spell' and any(line_text(l).startswith(('Casting Time:','Range:','Components:','Duration:')) for l in group))
        if is_table:
            flush_prose()
            if mode=='core':flush_table()
            mode='table'; row=cell_parts(group)
            if not row:continue
            if z==9.2 and 'SemiBold' in f and not tables:table_header.append(row);header_groups.append(group)
            else:tables.append(row);row_groups.append(group)
            continue
        flush_table()
        for l in group:
            text=line_text(l);font=font_of(l);size=size_of(l)
            if not text:continue
            if 'GillSans' in font and size>=12:
                flush_prose();emit_text(text,'heading');continue
            if (kind=='spell' and (text.startswith(('Casting Time:','Range:','Components:','Duration:')) or re.match(r'^(Level \d+ \w+|\w+ Cantrip)',text))) or (kind=='creature' and (font=='Optima-Bold' and re.match(r'^(AC |Initiative |HP |Speed |Skills |Gear |Senses |Languages |CR |Resistances |Immunities |Vulnerabilities |At Will:|\d+/Day[^:]*:)',text) or font=='Optima-Italic' and size==9.0 and re.match(r'^(Tiny|Small|Medium|Large|Huge|Gargantuan|Legendary Action Uses:)',text))):
                flush_prose();emit_text(text,'fact');continue
            if not prose and out and out[-1]['type']=='fact' and (font.startswith('Optima') and 'BoldItalic' not in font or kind=='spell' and 'GillSans' in font and size<12):
                out[-1]['text']=reflow([out[-1]['text'],text]);continue
            if text.startswith('•') or l['spans'][0]['text'].startswith('\t') or ('Bold' in font and len(l['spans'])>1 and 'Bold' not in l['spans'][-1]['font']):flush_prose()
            prose.append(l)
        flush_prose()
    flush_prose();flush_table()
    # Progression tables are independent reference blocks. Move them before
    # class features so a page break cannot interrupt a sentence with 20 rows.
    if kind=='class':
        progress=[b for b in out if b.get('caption')==name+' Features']
        if progress:
            out=[b for b in out if b not in progress]
            i=next((i+1 for i,b in enumerate(out) if b.get('caption')=='Core '+name+' Traits'),0)
            out[i:i]=progress
    # Join paragraphs split across a physical column/page boundary when the
    # previous fragment is unfinished and the next begins as a continuation.
    merged=[]
    for b in out:
        if merged and b['type']=='paragraph' and merged[-1]['type']=='paragraph' and not b.get('lead') and not re.search(r'[.!?:;”’)]$',merged[-1]['text']) and re.match(r'^[a-z]',b['text']):
            merged[-1]['text']=reflow([merged[-1]['text'],b['text']])
        else:merged.append(b)
    return merged

def add(kind,name,body,start,end,fields=None,segments=None):
    name=clean(name)
    key=kind+':'+name.casefold()
    text=clean(body)
    assert name and text, (kind,name,start)
    records.append(dict(id=str(uuid.uuid5(NS,key)),kind=kind,name=name,text=text,pageStart=start,pageEnd=end,fields=fields or {},layout=format_layout(segments,kind,name) if segments is not None else [dict(type="fact",text=t) for t in text.splitlines()]))

def field_data(kind,text):
    flat=' '.join(text.split())
    result={}
    if kind=='creature':
        for label,rx in [('armorClass',r'\bAC\s+(\d+)'),('hitPoints',r'\bHP\s+(\d[\d,]*)'),('challengeRating',r'\bCR\s+(\d+(?:/\d+)?)')]:
            m=re.search(rx,flat)
            if m: result[label]=m.group(1).replace(',','')
        m=re.match(r'(Tiny|Small|Medium|Large|Huge|Gargantuan)\s+([^,\n]+)',text)
        if m: result['size']=m.group(1); result['creatureType']=m.group(2).strip()
        for ability in ['Str','Dex','Con','Int','Wis','Cha']:
            m=re.search(r'\b'+ability+r'\s*(\d+)\s*([+−-]\s*\d+)\s*([+−-]?\s*\d+)',flat,re.I)
            if m: result[ability.lower()]=m.group(1);result[ability.lower()+'Save']=m.group(3).replace(' ','')
    elif kind=='spell':
        m=re.match(r'Level (\d+) (\w+)|([A-Za-z]+) Cantrip',flat)
        if m: result['level']=m.group(1) or '0';result['school']=m.group(2) or m.group(3)
        for label,next_label,key in [('Casting Time','Range','castingTime'),('Range','Components?','range'),('Components?','Duration','components')]:
            m=re.search(label+r':\s*(.*?)\s*'+next_label+r':',flat)
            if m:result[key]=m.group(1)
        m=re.search(r'Duration:\s*([^\n]+)',text)
        if m: result['duration']=m.group(1).strip()
    elif kind=='magic-item':
        # Rarity and category may be multiline or vary by variant; preserve printed header.
        result['itemType']=text.split('\n',1)[0].strip()
    elif kind=='feat':
        m=re.match(r'(Origin|General|Fighting Style|Epic Boon) Feat',flat)
        if m:result['category']=m.group(1)
    return result

def headings(start,end,kind,size,allow=None,stop=None):
    current=None; body=[]; segments=[]; last=start
    def flush():
        if current:
            t='\n'.join(body).strip()
            add(current[0],current[1],t,current[2],last,field_data(current[0],t),segments)
    for pg in range(start,end+1):
        for lines,texts,sz,font in blocks(pg,column_order=kind!='class'):
            j=0; group=[]
            while j<len(lines):
                span=lines[j]['spans'][0];z=round(span['size'],1);f=span['font']
                ishead=abs(z-size)<0.05 and 'GillSans-SemiBold' in f
                if ishead:
                    k=j+1
                    while k<len(lines) and round(lines[k]['spans'][0]['size'],1)==z and 'GillSans-SemiBold' in lines[k]['spans'][0]['font']:k+=1
                    title=' '.join(texts[j:k])
                    if allow is None or title in allow:
                        if group:segments.append(group);group=[]
                        flush();current=(allow[title] if isinstance(allow,dict) else kind,title,pg);body=[];segments=[];last=pg;j=k;continue
                if stop and stop(z,f,texts[j]):
                    if group:segments.append(group);group=[]
                    flush();current=None;body=[];segments=[]
                elif current:
                    body.append(texts[j]);group.append(lines[j]);last=pg
                j+=1
            if group:segments.append(group)
    flush()

headings(107,175,'spell',12.0)
headings(209,253,'magic-item',12.0)
headings(258,364,'creature',14.8,stop=lambda sz,f,t:sz>=18 and 'SemiBold' in f)
headings(87,88,'feat',12.0,stop=lambda sz,f,t:sz==14 and 'SemiBold' in f)
headings(176,191,'rule',12.0)
# Retag explicitly labelled conditions without modifying their original text.
for r in records:
    if r['kind']=='rule' and r['name'].endswith(' [Condition]'):
        r['kind']='condition';r['id']=str(uuid.uuid5(NS,'condition:'+r['name'].casefold()))
origins={**dict.fromkeys(['Acolyte','Criminal','Sage','Soldier'],'background'),**dict.fromkeys(['Dragonborn','Dwarf','Elf','Gnome','Goliath','Halfling','Human','Orc','Tiefling'],'species')}
headings(83,86,'species',12.0,allow=origins,stop=lambda sz,f,t:sz>=14 and 'SemiBold' in f)
headings(28,82,'class',18.0)
# Equipment reference and non-glossary rules are available as source-page records,
# preserving all table cells and source text, rather than guessing missing mechanics.
for kind,start,end,label in [('equipment-reference',89,103,'Equipment'),('rule',5,27,'Playing the Game / Character Creation'),('rule',104,106,'Spellcasting'),('rule',192,203,'Gameplay Toolbox'),('rule',204,208,'Magic Item Rules'),('rule',254,257,'Monster Rules')]:
    for pg in range(start,end+1):
        text='\n'.join('\n'.join(t) for _,t,_,_ in blocks(pg))
        add(kind,f'{label} — page {pg}',text,pg,pg,segments=[ls for ls,_,_,_ in blocks(pg)])
# Exact equipment table rows. Multiple wrapped cells are grouped by x-coordinate.
for pg,kind,columns,group_x,cell_x in [(91,'weapon',['damage','properties','mastery','weight','cost'],54,61),(92,'armor',['armorClass','strength','stealth','weight','cost'],68,75)]:
    group=''
    for lines,texts,sz,font in blocks(pg):
        if len(texts)==1 and 'Italic' in font and 9<=sz<=10 and abs(lines[0]['bbox'][0]-group_x)<4:
            group=texts[0]
        if len(texts)>=6 and font=='GillSans' and abs(lines[0]['bbox'][0]-cell_x)<4 and sz==9.5:
            cells=[]; positions=[]
            for line,t in zip(lines,texts):
                x=line['bbox'][0]
                if positions and abs(x-positions[-1])<3:cells[-1]+=' '+t
                else:positions.append(x);cells.append(t)
            assert len(cells)==6,(pg,cells)
            fields={'category':group,**dict(zip(columns,cells[1:]))}
            add(kind,cells[0],'\n'.join(f'{k}: {v}' for k,v in fields.items()),pg,pg,fields)
for lines,texts,sz,font in blocks(95):
    if len(texts)==3 and font=='GillSans' and sz==9.5:
        fields={'weight':texts[1],'cost':texts[2]}
        add('gear',texts[0],f'Weight: {texts[1]}\nCost: {texts[2]}',95,95,fields)
# Compare creature titles AND start pages with the source's own alphabetical index.
index={}
for pg in [2,3,4]:
    for line in DOC[pg-1].get_text().splitlines():
        m=re.match(r'(.+?)\.{3,}\s*(\d+)\s*$',line)
        if m and int(m.group(2))>=258 and clean(m.group(1)) not in ['Monsters A–Z','Animals']:index[clean(m.group(1))]=int(m.group(2))
actual={r['name']:r['pageStart'] for r in records if r['kind']=='creature'}
assert actual==index, (sorted(index.keys()-actual.keys()), sorted(actual.keys()-index.keys()),[(n,index[n],actual[n]) for n in index.keys()&actual.keys() if index[n]!=actual[n]])
assert len({r['id'] for r in records})==len(records)
counts=collections.Counter(r['kind'] for r in records)
assert all(all(k in r['fields'] for k in ['level','school','castingTime','range','components','duration']) for r in records if r['kind']=='spell'), [r['name'] for r in records if r['kind']=='spell' and 'level' not in r['fields']]
assert all(all(k in r['fields'] for k in ['armorClass','hitPoints','challengeRating']) for r in records if r['kind']=='creature'),[r['name'] for r in records if r['kind']=='creature' and not all(k in r['fields'] for k in ['armorClass','hitPoints','challengeRating'])]
meta={'version':'5.2.1','license':'CC-BY-4.0','attribution':ATTR,'sourceSha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),'pageCount':len(DOC),'counts':dict(sorted(counts.items()))}
OUT.write_text('// Generated from SRD 5.2.1. Content: CC-BY-4.0; see docs/SRD-5.2.1.md.\nimport type { SrdRecord, SrdMetadata } from "./types"\nexport const metadata: SrdMetadata = '+json.dumps(meta,ensure_ascii=False)+'\nconst entry = (value: SrdRecord): SrdRecord => value\nexport const catalog: readonly SrdRecord[] = [\n'+''.join('entry('+json.dumps(r,ensure_ascii=False,separators=(',',':'))+'),\n' for r in records)+']\n',encoding='utf-8',newline='\n')
print('Catalog:',len(records),dict(sorted(counts.items())))
