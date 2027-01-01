import {seq, tok, altPrio, ver} from "../combi";
import {Dash, InstanceArrow, ParenLeft, ParenRight, ParenRightW} from "../../1_lexer/tokens";
import {Constant} from "./constant";
import {FieldChain} from "./field_chain";
import {TextElement} from "./text_element";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

const dynIdent = tok(ParenLeft);
const dynClose = altPrio(tok(ParenRight), tok(ParenRightW));
const dynInside = altPrio(new FieldChain(), Constant);

// "text-001" is a text symbol, without an offset and length, see also Dynamic
function dynName(...behind: IStatementRunnable[]): IStatementRunnable {
  const name = behind.reduce((all, b) => seq(all, b), dynInside);
  return altPrio(seq(TextElement, dynClose), seq(name, dynClose));
}

export function dynComp(...inside: IStatementRunnable[]): IStatementRunnable {
  return ver(Release.v757, seq(tok(Dash), dynIdent, dynName(...inside)));
}

export function dynAttr(): IStatementRunnable {
  return ver(Release.v756, seq(tok(InstanceArrow), dynIdent, dynName()));
}
