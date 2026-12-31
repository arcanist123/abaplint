import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {ScopeType} from "../_scope_type";
import {StructureType} from "../../types/basic";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {Identifier} from "../../1_lexer/tokens/identifier";
import {DatabaseTable} from "../expressions/database_table";
import {Dynamic} from "../expressions/dynamic";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkDatabaseFields} from "../expressions/_check_database_fields";
import {AbstractType} from "../../types/basic/_abstract_type";
import {DatabaseTableSource} from "../expressions/database_table";
import {checkDatabaseWorkArea} from "../expressions/_check_database_work_area";

export class UpdateDatabase implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    let dbSource: DatabaseTableSource = undefined;
    const dbtab = node.findFirstExpression(Expressions.DatabaseTable);
    if (dbtab !== undefined) {
      dbSource = DatabaseTable.runSyntax(dbtab, input);
      const assignments = node.findAllExpressions(Expressions.SQLFieldAndValue);
      const fields = assignments
        .flatMap(fieldAndValue => fieldAndValue.findDirectExpressions(Expressions.SQLFieldName))
        .map(field => field.concatTokens().toUpperCase());
      // an unescaped name in a function is always a column
      fields.push(...assignments
        .flatMap(fieldAndValue => fieldAndValue.findAllExpressionsRecursive(Expressions.SQLFunctionInput))
        .flatMap(argument => argument.findDirectExpressions(Expressions.SQLFieldName))
        .map(field => field.concatTokens().toUpperCase())
        .filter(field => field !== "NULL"));
      fields.push(...node.findAllExpressions(Expressions.SQLCompare)
        .map(compare => compare.findDirectExpression(Expressions.SQLFieldName)?.concatTokens().toUpperCase())
        .filter(field => field !== undefined));
      checkDatabaseFields(fields, [dbSource], input, node.getFirstToken());
    }

    this.checkSeparators(node, input);

    const tableName = node.findDirectExpression(Expressions.DatabaseTable);
    const tokenName = tableName?.getFirstToken();
    if (tableName && tokenName) {
      // todo, this also finds structures, it should only find transparent tables
      const found = input.scope.getDDIC().lookupTable(tokenName.getStr());
      if (found instanceof StructureType) {
        input.scope.push(ScopeType.OpenSQL, "UPDATE", tokenName.getStart(), input.filename);
        for (const field of found.getComponents()) {
          const fieldToken = new Identifier(node.getFirstToken().getStart(), field.name);
          const id = new TypedIdentifier(fieldToken, input.filename, field.type);
          input.scope.addIdentifier(id);
        }
      }
    }

    const sourceTypes = new Map<ExpressionNode, AbstractType | undefined>();
    for (const s of node.findAllExpressions(Expressions.Source)) {
      sourceTypes.set(s, Source.runSyntax(s, input));
    }
    for (const s of node.findAllExpressions(Expressions.SimpleSource3)) {
      sourceTypes.set(s, Source.runSyntax(s, input));
    }

    for (const d of Dynamic.findOutsideTableExpressions(node)) {
      Dynamic.runSyntax(d, input);
    }

    checkDatabaseWorkArea(node, dbSource, sourceTypes, input);

    if (input.scope.getType() === ScopeType.OpenSQL) {
      input.scope.pop(node.getLastToken().getEnd());
    }

  }

  /** the old form, a list without commas, cannot have functions, and a list with a dynamic part cannot mix both forms */
  private checkSeparators(node: StatementNode, input: SyntaxInput): void {
    const children = node.getChildren();
    const assignments = children.filter(c => c.get() instanceof Expressions.SQLFieldAndValue
      || c.get() instanceof Expressions.Dynamic);
    const hasFunction = node.findDirectExpressions(Expressions.SQLFieldAndValue)
      .some(a => a.findDirectExpression(Expressions.SQLFunction) !== undefined);
    const hasDynamic = assignments.some(a => a.get() instanceof Expressions.Dynamic);
    const hasComma = children.some(c => c.getFirstToken().getStr() === ",");
    if (hasFunction === false && (hasDynamic === false || hasComma === false)) {
      return;
    }

    for (const assignment of assignments.slice(1)) {
      if (children[children.indexOf(assignment) - 1].getFirstToken().getStr() !== ",") {
        const message = "UPDATE, the assignments behind SET must be separated by commas";
        input.issues.push(syntaxIssue(input, assignment.getFirstToken(), message));
        return;
      }
    }
  }
}
