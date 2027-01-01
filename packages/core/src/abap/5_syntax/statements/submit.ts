import * as Expressions from "../../2_statements/expressions";
import {ParenLeft} from "../../1_lexer/tokens";
import {ExpressionNode, StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {Dynamic} from "../expressions/dynamic";
import {SyntaxInput} from "../_syntax_input";
import {ignoreSubstringBounds, isNegativeNumber, reportNegativeNumber} from "../expressions/_substring";

export class Submit implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    for (const s of node.findDirectExpressions(Expressions.SimpleSource4)) {
      Source.runSyntax(s, input);
    }

    for (const t of node.findDirectExpressions(Expressions.Target)) {
      Target.runSyntax(t, input);
    }

    for (const t of node.findDirectExpressions(Expressions.Dynamic)) {
      // with a length nothing is compared with the field, while an offset alone, "(name+12)", has to be inside of it
      const chain = t.findDirectExpression(Expressions.FieldChain);
      const negative = chain ? Submit.findWrongNegative(chain) : undefined;
      const hasLength = chain?.findDirectExpression(Expressions.FieldLength) !== undefined;
      Dynamic.runSyntax(t, chain && (hasLength || negative) ? ignoreSubstringBounds(input, chain) : input);
      if (negative) {
        reportNegativeNumber(negative, input);
      }
    }

  }

  // "(name+-1)", a negative offset needs a length, "+-0" is no offset. Nothing is known about a component that is found at runtime,
  // "struct-(comp)", but its name is not expected to be possible as a literal, "struct-('COMP')"
  private static findWrongNegative(chain: ExpressionNode): ExpressionNode | undefined {
    const offset = chain.findDirectExpression(Expressions.FieldOffset);
    const length = chain.findDirectExpression(Expressions.FieldLength);
    if (chain.findDirectExpression(Expressions.Constant)) {
      return [offset, length].find(n => n !== undefined && isNegativeNumber(n));
    } else if (chain.getChildren().some(c => c.get() instanceof ParenLeft)) {
      return undefined;
    }
    return offset && length === undefined && isNegativeNumber(offset) && /[1-9]/.test(offset.concatTokens()) ? offset : undefined;
  }
}