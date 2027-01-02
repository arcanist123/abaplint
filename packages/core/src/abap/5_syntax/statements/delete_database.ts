import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Dynamic} from "../expressions/dynamic";
import {DatabaseTable, DatabaseTableSource} from "../expressions/database_table";
import {findColumnsInCase} from "../expressions/_sql_case_columns";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";
import {checkDatabaseFields} from "../expressions/_check_database_fields";
import {SQLIn} from "../expressions/sql_in";
import {SQLHostVariables} from "../expressions/sql_host_variables";

export class DeleteDatabase implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findAllExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    for (const d of Dynamic.findOutsideTableExpressions(node)) {
      Dynamic.runSyntax(d, input);
    }

    for (const compare of node.findAllExpressions(Expressions.SQLCompare)) {
      const sqlin = compare.findDirectExpression(Expressions.SQLIn);
      if (sqlin !== undefined) {
        SQLIn.runSyntax(sqlin, input);
      }
    }

    const dbtab = node.findFirstExpression(Expressions.DatabaseTable);
    let dbSource: DatabaseTableSource = undefined;
    if (dbtab !== undefined) {
      dbSource = DatabaseTable.runSyntax(dbtab, input);
      const fields = node.findAllExpressions(Expressions.SQLCompare)
        .map(compare => compare.findDirectExpression(Expressions.SQLFieldName)?.concatTokens().toUpperCase())
        .filter(field => field !== undefined);
      for (const orderBy of node.findAllExpressions(Expressions.SQLOrderBy)) {
        fields.push(...orderBy.findAllExpressions(Expressions.SQLFieldName).map(field => field.concatTokens().toUpperCase()));
      }
      checkDatabaseFields(fields, [dbSource], input, node.getFirstToken());
    }

    const columnsInCase = findColumnsInCase(node, [dbSource], input);
    for (const s of node.findAllExpressions(Expressions.SimpleSource3)) {
      if (columnsInCase.has(s) === false) {
        Source.runSyntax(s, input);
      }
    }
    SQLHostVariables.runCalculations(node, input);

  }
}
