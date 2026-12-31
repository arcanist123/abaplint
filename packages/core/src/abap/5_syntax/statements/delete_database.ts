import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Dynamic} from "../expressions/dynamic";
import {DatabaseTable} from "../expressions/database_table";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";
import {checkDatabaseFields} from "../expressions/_check_database_fields";
import {SQLIn} from "../expressions/sql_in";
import {SQLCompareList} from "../expressions/sql_compare_list";

export class DeleteDatabase implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findAllExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }
    for (const s of node.findAllExpressions(Expressions.SimpleSource3)) {
      Source.runSyntax(s, input);
    }

    for (const d of Dynamic.findOutsideTableExpressions(node)) {
      Dynamic.runSyntax(d, input);
    }

    const compares = node.findAllExpressionsMulti([Expressions.SQLCompare, Expressions.SQLCompareList]);
    const lists = compares.filter(c => c.get() instanceof Expressions.SQLCompareList);
    for (const list of lists) {
      SQLCompareList.checkRightSide(list, input);
    }
    for (const compare of compares) {
      const sqlin = compare.findDirectExpression(Expressions.SQLIn);
      if (sqlin !== undefined) {
        SQLIn.runSyntax(sqlin, input);
      }
    }

    const dbtab = node.findFirstExpression(Expressions.DatabaseTable);
    if (dbtab !== undefined) {
      const dbSource = DatabaseTable.runSyntax(dbtab, input);
      const fields = compares
        .map(compare => compare.findDirectExpression(Expressions.SQLFieldName)?.concatTokens().toUpperCase())
        .filter(field => field !== undefined);
      fields.push(...lists.flatMap(list => SQLCompareList.findFieldNames(list)));
      for (const orderBy of node.findDirectExpressions(Expressions.SQLOrderBy)) {
        fields.push(...orderBy.findAllExpressions(Expressions.SQLFieldName).map(field => field.concatTokens().toUpperCase()));
      }
      checkDatabaseFields(fields, [dbSource], input, node.getFirstToken());
    }

  }
}
