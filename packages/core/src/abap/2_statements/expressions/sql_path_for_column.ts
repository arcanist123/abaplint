import {seq, tok, plus, altPrio, regex as reg, Expression, ver, AlsoIn} from "../combi";
import {Dash, WPlus} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {SQLPathSegment} from "./sql_path_segment";
import {Field} from "./field";
import {Release} from "../../../version";

export class SQLPathForColumn extends Expression {
  public getRunnable(): IStatementRunnable {
    // the name of a common table expression, "+cte~", or of a table or an alias
    const ctePrefix = seq(tok(WPlus), reg(/^\w+~$/));
    const tablePrefix = altPrio(ctePrefix, reg(/^(\/\w+\/)?\w+~$/));

    const withPrefix = seq(tablePrefix, plus(new SQLPathSegment(true)), tok(Dash), Field);
    const standalone = seq(plus(new SQLPathSegment()), tok(Dash), Field);

    return ver(Release.v740sp05, altPrio(withPrefix, standalone), {also: AlsoIn.OpenABAP});
  }
}
