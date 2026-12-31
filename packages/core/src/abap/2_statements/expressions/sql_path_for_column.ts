import {seq, tok, plus, altPrio, regex as reg, Expression, ver, AlsoIn} from "../combi";
import {Dash} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {SQLPathSegment} from "./sql_path_segment";
import {Field} from "./field";
import {Release} from "../../../version";

export class SQLPathForColumn extends Expression {
  private readonly needsPrefix: boolean;

  /** needsPrefix: only with the name of the source in front, as for a column on the right side of a comparison */
  public constructor(needsPrefix: boolean = false) {
    super();
    this.needsPrefix = needsPrefix;
  }

  public getRunnable(): IStatementRunnable {
    const tablePrefix = reg(/^(\/\w+\/)?\w+~$/);

    const withPrefix = seq(tablePrefix, plus(new SQLPathSegment(true)), tok(Dash), Field);
    const standalone = seq(plus(new SQLPathSegment()), tok(Dash), Field);

    return ver(Release.v740sp05, this.needsPrefix ? withPrefix : altPrio(withPrefix, standalone), {also: AlsoIn.OpenABAP});
  }
}
