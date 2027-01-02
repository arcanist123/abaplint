import {altPrio, seq, optPrio, Expression} from "../combi";
import {IStatementRunnable} from "../statement_runnable";

export class SQLPathJoinType extends Expression {
  private readonly targetOnly: boolean;

  /** targetOnly = true when the cardinality can be given for the target only, "TO ONE",
   * which is possible for an association defined with JOIN, but not in the filter of a path */
  public constructor(targetOnly: boolean = false) {
    super();
    this.targetOnly = targetOnly;
  }

  public getRunnable(): IStatementRunnable {
    const innerLike = altPrio("INNER", "LEFT OUTER", "RIGHT OUTER");
    const card = altPrio("EXACT ONE", "MANY", "ONE");
    const joinCard = seq(card, "TO", card);

    if (this.targetOnly) {
      return altPrio(
        seq(innerLike, optPrio(joinCard)),
        joinCard,
        seq("TO", altPrio("ONE", "MANY")),
      );
    }

    return altPrio(
      seq(innerLike, optPrio(joinCard)),
      joinCard,
    );
  }
}
