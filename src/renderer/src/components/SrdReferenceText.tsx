// SPDX-License-Identifier: AGPL-3.0-only
import { DiceText } from './DiceRoller'
import type { SrdRecord } from '../../../shared/srd/types'

export default function SrdReferenceText({record}:{record:SrdRecord}):React.JSX.Element {
  return <div className={`srd-reference srd-reference-${record.kind}`}>
    {record.layout.map((block,i)=>{
      if(block.type==='table'){
        if(block.irregular)return <section key={i} className="srd-table-scroll"><h3>{block.caption||'Source table'}</h3><p className="muted">Source table layout needs review; consult the cited SRD page for column alignment.</p>{block.rows.map((row,j)=><p key={j}><DiceText text={row.join(' · ')}/></p>)}</section>
        const width=Math.max(1,...block.rows.map(r=>r.length))
        const cells=(row:readonly string[],header:boolean)=><>{row.map((cell,j)=>header?<th key={j} scope="col" colSpan={j===row.length-1?width-row.length+1:1}><DiceText text={cell}/></th>:<td key={j} colSpan={j===row.length-1?width-row.length+1:1}><DiceText text={cell}/></td>)}</>
        return <div className="srd-table-scroll" key={i} tabIndex={0} aria-label={block.caption||'Reference table'}><table className="srd-table">
          {block.caption&&<caption><DiceText text={block.caption}/></caption>}
          {block.headerRows>0&&<thead>{block.rows.slice(0,block.headerRows).map((row,j)=><tr key={j}>{cells(row,true)}</tr>)}</thead>}
          <tbody>{block.rows.slice(block.headerRows).map((row,j)=><tr key={j}>{cells(row,false)}</tr>)}</tbody>
        </table></div>
      }
      if(block.type==='heading')return <h3 className="srd-section-heading" key={i}><DiceText text={block.text}/></h3>
      if(block.type==='fact'){
        const match=block.text.match(/^(Casting Time:|Range:|Components:|Duration:|AC |HP |Initiative |Speed |Skills |Gear |Senses |Languages |CR |Resistances |Immunities |Vulnerabilities )(.+)$/)
        return <p className="srd-fact" key={i}>{match?<><strong>{match[1].trim()}</strong>{' '}<DiceText text={match[2]}/></>:<DiceText text={block.text}/>}</p>
      }
      return <p key={i} className="srd-paragraph">{block.lead&&block.text.startsWith(block.lead)?<><strong><DiceText text={block.lead}/></strong><DiceText text={block.text.slice(block.lead.length)}/></>:<DiceText text={block.text}/>}</p>
    })}
  </div>
}
