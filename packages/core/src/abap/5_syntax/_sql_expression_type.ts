import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../nodes";
import {CharacterType, DateType, DecFloat16Type, DecFloat34Type, DecFloatType, FloatType, HexType, Integer8Type, IntegerType,
  NumericType, PackedType, StringType, TimeType, UTCLongType, XStringType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {DDIC} from "../../ddic";
import {Issue} from "../../issue";
import {LanguageVersion, Release, releaseAtLeast} from "../../version";
import {CurrentScope} from "./_current_scope";
import {SyntaxInput} from "./_syntax_input";
import {Constant} from "./expressions/constant";
import {FieldChain} from "./expressions/field_chain";

export type FieldTypeLookup = (code: string) => AbstractType | undefined;
export type SQLNode = ExpressionNode | TokenNode;
/** host: an ABAP variable, behind "@" */
type SQLOperand = {node: ExpressionNode, host: boolean};

const operatorTokens = new Set(["+", "-", "*", "/", "&&"]);
// the type of a packed number has at most this many digits and decimals in ABAP SQL
const maxDigits = 31;
const maxDecimals = 14;
// types without a length, the common type of operands that all have the same one
const sameKind = [StringType, XStringType, FloatType, UTCLongType];
// the result has the type of the argument, also with another length of its value
const sameTypeAsFirstArgument = new Set(["UPPER", "LOWER", "LTRIM", "RTRIM", "INITCAP"]);
// the result has the type of the argument
const sameTypeAggregations = new Set(["MAX", "MIN", "SUM", "MEDIAN", "VAR", "STDDEV", "FIRST_VALUE", "LAST_VALUE"]);

// typed literals that can be empty
const canBeEmpty = new Set(["CHAR", "CLNT", "CUKY", "LANG", "RAWSTRING", "SSTRING", "STRING", "UNIT", "UTCLONG"]);

/** functions and aggregations with a result of the same type for all arguments */
const fixedTypes: {names: string[], type: () => AbstractType}[] = [
  {names: ["LENGTH", "INSTR", "LOCATE", "DATS_IS_VALID", "TIMS_IS_VALID", "TSTMP_IS_VALID", "IS_VALID",
    "DATS_DAYS_BETWEEN", "DATN_DAYS_BETWEEN", "DAYS_BETWEEN", "WEEKDAY",
    "EXTRACT_YEAR", "EXTRACT_MONTH", "EXTRACT_DAY", "EXTRACT_HOUR", "EXTRACT_MINUTE", "EXTRACT_SECOND"], type: () => IntegerType.get()},
  {names: ["LIKE_REGEXPR", "OCCURRENCES_REGEXPR", "LOCATE_REGEXPR", "LOCATE_REGEXPR_AFTER"], type: () => IntegerType.get()},
  {names: ["GROUPING", "IS_MASKED"], type: () => IntegerType.get(undefined, 1)},
  {names: ["ROW_NUMBER", "RANK", "DENSE_RANK", "NTILE"], type: () => new Integer8Type()},
  {names: ["DATS_ADD_DAYS", "DATS_ADD_MONTHS", "DATN_ADD_DAYS", "DATN_ADD_MONTHS",
    "TSTMP_TO_DATS", "DATS_TO_DATN", "DATS_FROM_DATN"], type: () => new DateType()},
  {names: ["TSTMP_TO_TIMS", "TIMS_TO_TIMN", "TIMS_FROM_TIMN"], type: () => new TimeType()},
  {names: ["TSTMP_CURRENT_UTCTIMESTAMP", "DATS_TIMS_TO_TSTMP", "TSTMP_ADD_SECONDS", "TSTMP_SECONDS_BETWEEN"],
    type: () => new PackedType(8, 0)},
  {names: ["UTCL_SECONDS_BETWEEN", "TSTMPL_FROM_UTCL"], type: () => new PackedType(11, 7)},
  {names: ["UTCL_CURRENT", "UTCL_ADD_SECONDS", "TSTMPL_TO_UTCL"], type: () => new UTCLongType()},
  {names: ["CURR_TO_DECFLOAT_AMOUNT"], type: () => new DecFloat34Type()},
  {names: ["CORR", "CORR_SPEARMAN"], type: () => new FloatType()},
  {names: ["TSTMP_TO_DST"], type: () => new CharacterType(1)},
  {names: ["ABAP_USER_TIMEZONE", "ABAP_SYSTEM_TIMEZONE"], type: () => new CharacterType(6)},
  {names: ["MONTHNAME", "DAYNAME"], type: () => new CharacterType(9)},
  {names: ["STRING_AGG", "TO_CLOB", "AS_GEO_JSON"], type: () => StringType.get()},
  {names: ["REPLACE_REGEXPR"], type: () => StringType.get()},
  {names: ["TO_BLOB"], type: () => XStringType.get()},
  {names: ["UUID"], type: () => new HexType(16)},
];
const fixedTypeOf = new Map(fixedTypes.flatMap(({names, type}) => names.map((n): [string, () => AbstractType] => [n, type])));

/** The types of SQL expressions in the SELECT list. Every method returns undefined if the type is not known,
 *  a wrong type would give errors for valid code */
export class SQLExpressionType {
  private readonly lookup: FieldTypeLookup;
  private readonly input: SyntaxInput;

  public constructor(lookup: FieldTypeLookup, input: SyntaxInput) {
    this.lookup = lookup;
    this.input = input;
  }

  public static countResultType(scope: CurrentScope): AbstractType {
    if (releaseAtLeast(scope.getRelease(), Release.v750)
        || scope.getOpenABAP()
        || scope.getLanguageVersion() === LanguageVersion.Cloud) {
      return new Integer8Type();
    } else {
      return IntegerType.get();
    }
  }

  /** the operands and operators of an expression, parentheses are dropped as they do not change the type */
  public static split(nodes: readonly SQLNode[]): {operands: SQLOperand[], operators: string[]} {
    const operands: SQLOperand[] = [];
    const operators: string[] = [];
    let host = false;
    for (const node of nodes) {
      if (node instanceof ExpressionNode) {
        const type = node.get();
        if (host === false && (type instanceof Expressions.SQLFunctionInput || type instanceof Expressions.SQLSource)) {
          const inner = this.split(node.getChildren());
          operands.push(...inner.operands);
          operators.push(...inner.operators);
        } else {
          operands.push({node, host});
        }
        host = false;
        continue;
      }
      const str = node.concatTokens();
      if (str === "@") {
        host = true;
      } else if (operatorTokens.has(str)) {
        operators.push(str);
      }
    }
    return {operands, operators};
  }

  /** the type of a column with the expression the nodes are the operands, operators and parentheses of,
   *  "keepDigits" is for a column other expressions calculate with */
  public typeOf(nodes: readonly SQLNode[], keepDigits = false): AbstractType | undefined {
    const type = this.infer(nodes);
    const {operands, operators} = SQLExpressionType.split(nodes);
    if (keepDigits) {
      return type;
    } else if (operators.length === 0 && operands[0]?.host === false && operands[0].node.get() instanceof Expressions.SQLFieldName) {
      return type;
    }
    return SQLExpressionType.withoutDigits(type);
  }

  /** the type of the column of UNION, INTERSECT and EXCEPT, from the types of all the selects */
  public static typeOfSetOperation(types: (AbstractType | undefined)[], keepDigits = false): AbstractType | undefined {
    const [first] = types;
    if (types.every(t => t?.toText(0) === first?.toText(0) && this.digits(t) === this.digits(first))) {
      return first;
    }
    // numbers, texts and dates cannot be mixed, nor packed numbers with different decimals
    const isInteger = (t: AbstractType | undefined) => t instanceof IntegerType || t instanceof Integer8Type;
    const possible = types.every(t => t !== undefined && (t.constructor === first?.constructor || (isInteger(t) && isInteger(first)))
      && (t instanceof PackedType && first instanceof PackedType ? t.getDecimals() === first.getDecimals() : true)
      && (t instanceof NumericType && first instanceof NumericType ? t.getLength() === first.getLength() : true));
    const type = possible ? this.commonType(types) : undefined;
    return keepDigits ? type : this.withoutDigits(type);
  }

  /** the type including the number of digits, which a type of ABAP does not have */
  private infer(nodes: readonly SQLNode[]): AbstractType | undefined {
    const terms = SQLExpressionType.terms(nodes);
    let index = 0;

    const factor = (): AbstractType | undefined => {
      const term = terms[index++];
      if (term === "-" || term === "+") {
        return this.signedType(factor());
      } else if (term === "(") {
        const type = sum();
        return terms[index++] === ")" ? type : undefined;
      }
      return term === undefined || typeof term === "string" ? undefined : this.operandType(term);
    };
    const chain = (next: () => AbstractType | undefined, operators: string[]) => () => {
      let type = next();
      while (operators.includes(terms[index] as string)) {
        const operator = terms[index++] as string;
        type = this.operationType(type, operator, next());
      }
      return type;
    };
    const product = chain(factor, ["*", "/"]);
    const sum: () => AbstractType | undefined = chain(product, ["+", "-", "&&"]);

    const type = sum();
    return index === terms.length ? type : undefined;
  }

  /** operands, operators and parentheses, "@( var )" is one operand */
  private static terms(nodes: readonly SQLNode[]): (SQLOperand | string)[] {
    const terms: (SQLOperand | string)[] = [];
    let host = false;
    let hostParentheses = false;
    for (const node of nodes) {
      if (node instanceof ExpressionNode) {
        if (host === false && (node.get() instanceof Expressions.SQLFunctionInput || node.get() instanceof Expressions.SQLSource)) {
          terms.push("(", ...this.terms(node.getChildren()), ")");
        } else {
          terms.push({node, host});
        }
        host = false;
        continue;
      }
      const str = node.concatTokens();
      if (str === "@") {
        host = true;
      } else if (str === "(" && host) {
        hostParentheses = true;
      } else if (str === ")" && hostParentheses) {
        hostParentheses = false;
      } else if (str === "(" || str === ")" || operatorTokens.has(str)) {
        terms.push(str);
      }
    }
    return terms;
  }

  private operandType(operand: SQLOperand): AbstractType | undefined {
    const {node, host} = operand;
    if (host) {
      return this.hostType(node);
    }
    const type = node.get();
    if (type instanceof Expressions.SQLFieldName || type instanceof Expressions.SQLAliasField) {
      return this.lookup(node.concatTokens().toUpperCase());
    } else if (type instanceof Expressions.Constant) {
      return this.constantType(node);
    } else if (type instanceof Expressions.SimpleSource3) {
      const constant = node.findDirectExpression(Expressions.Constant);
      return constant ? this.constantType(constant) : undefined;
    } else if (type instanceof Expressions.SQLFunction) {
      return this.functionType(node);
    } else if (type instanceof Expressions.SQLAggregation) {
      return this.aggregationType(node);
    } else if (type instanceof Expressions.SQLCase) {
      return this.caseType(node);
    } else if (type instanceof Expressions.SQLTypedLiteral) {
      return this.typedLiteralType(node);
    }
    return undefined;
  }

  /** "@var" or "@( var )", the type of an ABAP expression in the parentheses is not inferred */
  private hostType(node: ExpressionNode): AbstractType | undefined {
    const single = node.getChildren().length === 1 ? node.getFirstChild() : undefined;
    const chain = [node, single].find(n => n?.get() instanceof Expressions.SimpleFieldChain2
      || n?.get() instanceof Expressions.FieldChain);
    if (!(chain instanceof ExpressionNode)) {
      return undefined;
    }
    // only resolve the type here, errors for the host variable are not reported by this lookup
    const issues: Issue[] = [];
    const type = FieldChain.runSyntax(chain, {...this.input, issues});
    // a generic host type cannot type the inline declaration, keep it voided
    if (issues.length > 0 || type === undefined || type.isGeneric()) {
      return undefined;
    }
    return type;
  }

  /** the type without the mark that it is from a literal, it is the type of a column */
  private constantType(node: ExpressionNode): AbstractType | undefined {
    const type = Constant.runSyntax(node);
    if (type instanceof CharacterType) {
      return new CharacterType(type.getLength());
    } else if (type instanceof PackedType) {
      return new PackedType(type.getLength(), type.getDecimals());
    } else if (type instanceof IntegerType) {
      return IntegerType.get();
    }
    return StringType.get();
  }

  /** the text of a literal, 'abc' or CHAR`abc` */
  private static literalText(node: ExpressionNode): string | undefined {
    const literal = node.getLastToken().getStr();
    if (node.get() instanceof Expressions.SQLTypedLiteral) {
      return literal.slice(1, -1).replace(/``/g, "`");
    }
    return node.get() instanceof Expressions.Constant && node.concatTokens().startsWith("'")
      ? node.concatTokens().slice(1, -1).replace(/''/g, "'") : undefined;
  }

  /** CHAR`abc`, the length is the one of the text */
  private typedLiteralType(node: ExpressionNode): AbstractType | undefined {
    const name = node.getFirstToken().getStr().toUpperCase();
    const literal = node.getLastToken().getStr();
    const length = SQLExpressionType.literalText(node)?.length ?? 0;
    if (["DEC", "CURR", "QUAN"].includes(name)) {
      const [, integers, decimals = ""] = literal.match(/^`-?0*(\d*)(?:\.(\d+))?`$/) ?? [];
      if (integers === undefined) {
        return undefined;
      }
      return SQLExpressionType.packedType(Math.max(integers.length, decimals ? 0 : 1), decimals.length);
    } else if (length === 0 && canBeEmpty.has(name) === false) {
      return undefined;
    }
    if (name === "UNIT") {
      return this.unitType(Math.max(2, length));
    }
    return this.dictionaryType(name, name === "RAW" ? Math.ceil(length / 2) : Math.max(1, length));
  }

  /** the dictionary type UNIT has 2 or 3 characters */
  private unitType(length: number | undefined): AbstractType | undefined {
    return length === 2 || length === 3 ? new CharacterType(length) : undefined;
  }

  private dictionaryType(name: string, length?: number, decimals?: number): AbstractType {
    return new DDIC(this.input.scope.getRegistry()).textToType({
      text: name, length: length?.toString(), decimals: decimals?.toString(), infoText: "SQL expression"});
  }

  /** the number of digits of a number without an exponent, the packed type of a column has the digits of the dictionary */
  private static digits(type: AbstractType | undefined): number | undefined {
    if (type instanceof PackedType) {
      return type.getDigits();
    } else if (type instanceof Integer8Type) {
      return type.getAbstractTypeData()?.digits ?? 19;
    } else if (type instanceof IntegerType) {
      return type.getAbstractTypeData()?.digits ?? this.integerDigits(type);
    }
    return undefined;
  }

  private static integerDigits(type: IntegerType): number {
    return {1: 3, 2: 5, 4: 10}[type.getBytes()];
  }

  private static decimals(type: AbstractType | undefined): number {
    return type instanceof PackedType ? type.getDecimals() : 0;
  }

  private static withoutDigits(type: AbstractType | undefined): AbstractType | undefined {
    const {digits, ...data} = type?.getAbstractTypeData() ?? {};
    if (digits === undefined) {
      return type;
    } else if (type instanceof PackedType) {
      return new PackedType(type.getLength(), type.getDecimals(), data);
    } else if (type instanceof Integer8Type) {
      return new Integer8Type();
    }
    return type instanceof IntegerType ? IntegerType.get(undefined, type.getBytes()) : type;
  }

  /** undefined if there are too many digits, that is an error in ABAP SQL */
  private static packedType(integers: number, decimals: number): AbstractType | undefined {
    const digits = integers + decimals;
    if (digits > maxDigits || decimals > maxDecimals) {
      return undefined;
    }
    return new PackedType(Math.floor(digits / 2) + 1, decimals, {digits});
  }

  /** a value with a sign and ABS */
  private signedType(type: AbstractType | undefined): AbstractType | undefined {
    if (type instanceof IntegerType) {
      return IntegerType.get({digits: Math.max(10, SQLExpressionType.digits(type) ?? 0)});
    }
    const isNumber = [DecFloat34Type, DecFloat16Type, PackedType, FloatType, Integer8Type].some(c => type instanceof c);
    return isNumber ? type : undefined;
  }

  private operationType(left: AbstractType | undefined, operator: string, right: AbstractType | undefined): AbstractType | undefined {
    if (left === undefined || right === undefined) {
      return undefined;
    } else if (operator === "&&") {
      return left instanceof CharacterType && right instanceof CharacterType ? this.concatenatedType([left, right]) : undefined;
    }

    const types = [left, right];
    const has = (c: typeof PackedType | typeof DecFloat34Type | typeof DecFloat16Type | typeof FloatType) =>
      types.some(t => t instanceof c);
    const digits = types.map(t => SQLExpressionType.digits(t));
    if (types.some((t, i) => digits[i] === undefined
        && !(t instanceof DecFloat34Type || t instanceof DecFloat16Type || t instanceof FloatType))) {
      return undefined;
    } else if (has(DecFloat34Type)) {
      return new DecFloat34Type();
    } else if (has(DecFloat16Type)) {
      return new DecFloat16Type();
    } else if (has(FloatType)) {
      return has(PackedType) ? undefined : new FloatType();
    }

    // integers have digits too, they count when the result is an operand of a packed calculation
    const [d1, d2] = types.map(t => SQLExpressionType.decimals(t));
    const [i1, i2] = [digits[0]! - d1, digits[1]! - d2];
    const decimals = operator === "*" ? d1 + d2 : Math.max(d1, d2);
    let integers = (operator === "*" ? i1 + i2 : Math.max(i1, i2)) + 1;
    if (decimals === 0) {
      integers = Math.min(integers, maxDigits);
    }
    if (has(PackedType)) {
      return operator === "/" ? undefined : SQLExpressionType.packedType(integers, decimals);
    }
    return SQLExpressionType.integerType(types, integers);
  }

  /** the largest of several integer types */
  private static integerType(types: (AbstractType | undefined)[], digits: number, minimum: 1 | 4 = 4): AbstractType {
    if (types.some(t => t instanceof Integer8Type)) {
      return new Integer8Type({digits});
    }
    const bytes = types.map(t => t instanceof IntegerType ? t.getBytes() : 4);
    const largest = minimum === 4 || bytes.includes(4) ? 4 : bytes.includes(2) ? 2 : 1;
    return IntegerType.get({digits}, largest);
  }

  /** the number of characters of a type that is a text for ABAP SQL */
  private static textLength(type: AbstractType | undefined): number | undefined {
    if (type instanceof CharacterType || type instanceof NumericType) {
      return type.getLength();
    } else if (type instanceof DateType) {
      return 8;
    } else if (type instanceof TimeType) {
      return 6;
    }
    return undefined;
  }

  private concatenatedType(types: (AbstractType | undefined)[], spaces = 0): AbstractType | undefined {
    let length = spaces;
    for (const type of types) {
      const part = SQLExpressionType.textLength(type);
      if (part === undefined) {
        return undefined;
      }
      length += part;
    }
    return new CharacterType(length);
  }

  /** the type of an expression that has the value of one of several operands, CASE and COALESCE */
  private static commonType(types: (AbstractType | undefined)[]): AbstractType | undefined {
    const first = types[0];
    if (first === undefined || types.length === 1) {
      return first;
    }

    const lengths = types.map(t => SQLExpressionType.textLength(t));
    if (lengths.every((l): l is number => l !== undefined)) {
      const length = Math.max(...lengths);
      if (types.every(t => t instanceof NumericType)) {
        return new NumericType(length);
      } else if (types.every(t => t instanceof DateType) || types.every(t => t instanceof TimeType)) {
        return first;
      }
      return new CharacterType(length);
    } else if (sameKind.some(c => types.every(t => t instanceof c))) {
      return first;
    } else if (types.every(t => t instanceof StringType || SQLExpressionType.textLength(t) !== undefined)) {
      return StringType.get();
    } else if (types.every((t): t is HexType => t instanceof HexType)) {
      const [hex] = types;
      return types.every(t => t.getLength() === hex.getLength()) ? hex : undefined;
    }

    if (types.some(t => t instanceof DecFloat34Type || t instanceof DecFloat16Type)) {
      const isNumber = (t: AbstractType | undefined) => t instanceof DecFloat34Type || t instanceof DecFloat16Type
        || SQLExpressionType.digits(t) !== undefined;
      return types.every(isNumber) ? types.find(t => t instanceof DecFloat34Type) ?? new DecFloat16Type() : undefined;
    }
    const digits = types.map(t => SQLExpressionType.digits(t));
    if (digits.every((d): d is number => d !== undefined) === false) {
      return undefined;
    } else if (types.some(t => t instanceof PackedType) === false) {
      return this.integerType(types, Math.max(...digits), 1);
    }
    const decimals = types.map(t => SQLExpressionType.decimals(t));
    const isSame = types.every((t, i) => t instanceof PackedType && digits[i] === digits[0] && decimals[i] === decimals[0]);
    return isSame ? first : this.packedType(Math.max(...digits.map((d, i) => d - decimals[i])), Math.max(...decimals));
  }

  private static isNull(nodes: readonly SQLNode[]): boolean {
    return nodes.length === 1 && nodes[0].concatTokens().toUpperCase() === "NULL";
  }

  /** the results behind THEN and ELSE */
  private caseType(node: ExpressionNode): AbstractType | undefined {
    const results: SQLNode[][] = [];
    let current: SQLNode[] | undefined;
    for (const child of node.getChildren()) {
      const keyword = child instanceof ExpressionNode ? "" : child.concatTokens().toUpperCase();
      if (keyword === "THEN" || keyword === "ELSE") {
        current = [];
        results.push(current);
      } else if (keyword === "WHEN" || keyword === "END") {
        current = undefined;
      } else {
        current?.push(child);
      }
    }
    return SQLExpressionType.commonType(results.filter(r => SQLExpressionType.isNull(r) === false).map(r => this.infer(r)));
  }

  private aggregationType(node: ExpressionNode): AbstractType | undefined {
    const name = node.getFirstToken().getStr().toUpperCase();
    const fixed = fixedTypeOf.get(name);
    if (name === "COUNT") {
      return SQLExpressionType.countResultType(this.input.scope);
    } else if (fixed) {
      return fixed();
    } else if (name === "LEAD" || name === "LAG") {
      // the third argument is the value if there is no such row
      const inputs = node.findDirectExpressions(Expressions.SQLFunctionInput);
      return SQLExpressionType.commonType([inputs[0], inputs[2]].filter(i => i !== undefined).map(i => this.infer([i])));
    } else if (sameTypeAggregations.has(name) === false && name !== "AVG") {
      return undefined;
    }

    // without SQL expressions in the release the argument is the name of the field
    const argument = node.findDirectExpression(Expressions.SQLFieldName) ?? node.findDirectExpression(Expressions.SQLFunctionInput);
    const type = argument ? this.infer([argument]) : undefined;
    if (name !== "AVG") {
      // the result has the type of the argument
      return type;
    }
    return node.findDirectTokenByText("AS") ? this.averageCastType(node) : this.averageType(type);
  }

  /** AVG( field ), the result is of type FLTP, or a decimal floating point number if the field is one */
  private averageType(type: AbstractType | undefined): AbstractType | undefined {
    if (type instanceof DecFloatType || type instanceof DecFloat16Type || type instanceof DecFloat34Type) {
      return type;
    } else if (type instanceof IntegerType || type instanceof PackedType || type instanceof FloatType) {
      return new FloatType();
    }
    return undefined;
  }

  /** AVG( field AS dtype ) */
  private averageCastType(node: ExpressionNode): AbstractType | undefined {
    if (node.findDirectTokenByText("D16N")) {
      return new DecFloat16Type();
    } else if (node.findDirectTokenByText("D34N")) {
      return new DecFloat34Type();
    } else if (node.findDirectTokenByText("FLTP")) {
      return new FloatType();
    }
    // DEC, CURR and QUAN, the first input is the field
    const [length, decimals] = node.findDirectExpressions(Expressions.SQLFunctionInput).slice(1).map(e => this.numberOf(e));
    if (length === undefined || decimals === undefined || length === 0) {
      return undefined;
    }
    return new PackedType(Math.floor(length / 2) + 1, decimals, {digits: length});
  }

  /** the value of a number without a sign, 5 or INT4`5` */
  private numberOf(node: ExpressionNode | undefined): number | undefined {
    const str = node?.concatTokens() ?? "";
    const digits = str.match(/^(?:(\d+)|INT[1248]`(\d+)`)$/i);
    return digits ? parseInt(digits[1] ?? digits[2], 10) : undefined;
  }

  private functionType(node: ExpressionNode): AbstractType | undefined {
    const name = node.getFirstToken().getStr().toUpperCase();
    const inputs = node.findDirectExpressions(Expressions.SQLFunctionInput);
    const fixed = fixedTypeOf.get(name);
    if (name === "CAST") {
      return this.castType(node);
    } else if (fixed) {
      return fixed();
    } else if (name === "COALESCE" || name === "GREATEST" || name === "LEAST") {
      const values = inputs.filter(i => SQLExpressionType.isNull(i.getChildren()) === false);
      return SQLExpressionType.commonType(values.map(i => this.infer([i])));
    } else if (name === "CURRENCY_CONVERSION" || name === "UNIT_CONVERSION") {
      return this.namedArgumentType(node, name === "UNIT_CONVERSION" ? "QUANTITY" : "AMOUNT");
    } else if (name === "SUBSTRING_REGEXPR") {
      return this.namedArgumentType(node, "VALUE");
    } else if (inputs.length === 0) {
      return undefined;
    }

    const first = this.infer([inputs[0]]);
    if (name === "ABS") {
      return this.signedType(first);
    } else if (name === "ROUND" || name === "CEIL" || name === "FLOOR") {
      return this.roundedType(name, first);
    } else if (name === "DIV" || name === "MOD") {
      return this.integerDivisionType(name, first, this.infer([inputs[1]]));
    } else if (name === "ADD_DAYS" || name === "ADD_MONTHS") {
      return first instanceof DateType || first instanceof UTCLongType ? first : undefined;
    } else if (name === "ALLOW_PRECISION_LOSS") {
      return first;
    } else if (name === "BINTOHEX") {
      return first instanceof HexType ? new CharacterType(first.getLength() * 2) : undefined;
    } else if (name === "HEXTOBIN") {
      const length = SQLExpressionType.textLength(first);
      return length && length % 2 === 0 ? new HexType(length / 2) : undefined;
    } else if (name === "REPLACE") {
      return this.replaceType(inputs);
    } else if (name === "DIVISION") {
      return this.divisionType(inputs);
    } else if (name === "CONCAT") {
      const second = this.infer([inputs[1]]);
      if (first && second && (first instanceof StringType || second instanceof StringType)) {
        return StringType.get();
      }
      return this.concatenatedType([first, second]);
    } else if (name === "CONCAT_WITH_SPACE") {
      const spaces = this.numberOf(inputs[2]);
      return spaces === undefined ? undefined : this.concatenatedType([first, this.infer([inputs[1]])], spaces);
    } else if (name === "SUBSTRING" && first instanceof StringType) {
      return this.numberOf(inputs[2]) ? first : undefined;
    } else if (name === "SUBSTRING" || name === "LEFT" || name === "RIGHT" || name === "LPAD" || name === "RPAD") {
      const length = this.numberOf(inputs[name === "SUBSTRING" ? 2 : 1]);
      return length && SQLExpressionType.textLength(first) !== undefined ? new CharacterType(length) : undefined;
    } else if (sameTypeAsFirstArgument.has(name)) {
      return first instanceof StringType || first instanceof CharacterType ? first : this.concatenatedType([first]);
    }
    return undefined;
  }

  /** the type of the value in "name = value" */
  private namedArgumentType(node: ExpressionNode, name: string): AbstractType | undefined {
    const children = node.getChildren();
    const index = children.findIndex(c => c.concatTokens().toUpperCase() === name);
    const value = index < 0 ? undefined : children[index + 2];
    return value ? this.infer([value]) : undefined;
  }

  /** ROUND, CEIL and FLOOR, one digit more as the value can be rounded up */
  private roundedType(name: string, type: AbstractType | undefined): AbstractType | undefined {
    if (type instanceof DecFloat16Type || type instanceof DecFloat34Type) {
      return type;
    } else if (type instanceof PackedType) {
      const decimals = type.getDecimals();
      const integers = type.getDigits() - decimals + 1;
      if (name === "ROUND") {
        return SQLExpressionType.packedType(Math.min(integers, maxDigits - decimals), decimals);
      }
      return decimals === 0 ? undefined : SQLExpressionType.packedType(integers, 0);
    }
    return name === "ROUND" && (type instanceof IntegerType || type instanceof Integer8Type) ? this.signedType(type) : undefined;
  }

  /** DIV has the digits of the dividend, MOD the ones of the divisor */
  private integerDivisionType(name: string, dividend: AbstractType | undefined,
                              divisor: AbstractType | undefined): AbstractType | undefined {
    const types = [dividend, divisor];
    const digits = SQLExpressionType.digits(name === "DIV" ? dividend : divisor);
    if (digits === undefined || types.some(t => SQLExpressionType.digits(t) === undefined || SQLExpressionType.decimals(t) > 0)) {
      return undefined;
    } else if (types.some(t => t instanceof PackedType)) {
      return SQLExpressionType.packedType(digits, 0);
    }
    return SQLExpressionType.integerType(types, digits, 1);
  }

  /** REPLACE( text, old, new ), the length if as many as possible are replaced */
  private replaceType(inputs: readonly ExpressionNode[]): AbstractType | undefined {
    const args = inputs.map(i => SQLExpressionType.split([i]));
    // the value of a constant counts, and not the length of its type
    if (args.some(a => a.operands.some(o => o.host))) {
      return undefined;
    }
    const types = inputs.map(i => this.infer([i]));
    const [text, old, replacement] = args.map(({operands, operators}, i) => {
      const node = operands[0]?.node;
      const literal = operators.length === 0 && node ? SQLExpressionType.literalText(node) : undefined;
      // trailing blanks of a literal do not count
      return literal !== undefined ? literal.trimEnd().length
        : i === 1 && types[i] !== undefined ? 1 : SQLExpressionType.textLength(types[i]);
    });
    if (types.every(t => t instanceof StringType || SQLExpressionType.textLength(t) !== undefined)
        && (types[0] instanceof StringType || types[2] instanceof StringType)) {
      return StringType.get();
    } else if (!text || old === undefined || replacement === undefined) {
      return undefined;
    }
    const length = old === 0 || replacement <= old ? text : Math.floor(text / old) * replacement + text % old;
    return length > 1333 ? undefined : new CharacterType(length);
  }

  /** CAST( operand AS dtype ), without a length it is the one of the operand */
  private castType(node: ExpressionNode): AbstractType | undefined {
    const children = node.getChildren();
    const as = children.findIndex(c => !(c instanceof ExpressionNode) && c.concatTokens().toUpperCase() === "AS");
    const name = children[as + 1].concatTokens().toUpperCase();
    if (name === "SSTRING") {
      return StringType.get();
    } else if (node.findDirectTokenByText("@")) {
      // the length is a constant
      return undefined;
    }

    const lengths = node.findDirectExpressionsMulti([Expressions.Integer, Expressions.SQLTypedLiteral]);
    if (lengths.length === 0) {
      return this.castTypeWithoutLength(name, this.infer(children.slice(2, as)));
    }
    const [length, decimals] = lengths.map(i => this.numberOf(i));
    if (length === undefined || length === 0) {
      return undefined;
    }
    return name === "UNIT" ? this.unitType(length) : this.dictionaryType(name, length, decimals);
  }

  private castTypeWithoutLength(name: string, operand: AbstractType | undefined): AbstractType | undefined {
    const text = SQLExpressionType.textLength(operand);
    switch (name) {
      case "CHAR":
        return this.castToCharType(operand);
      case "NUMC":
        return text === undefined ? undefined : this.dictionaryType(name, text);
      case "UNIT":
        return this.unitType(text);
      case "RAW":
        return operand instanceof HexType ? operand : undefined;
      case "DEC":
      case "CURR":
      case "QUAN":
        return this.castToPackedType(operand);
      default:
        return this.dictionaryType(name);
    }
  }

  /** a number has room for all the digits, the sign and the decimal point, or for the exponent */
  private castToCharType(operand: AbstractType | undefined): AbstractType | undefined {
    let length = SQLExpressionType.textLength(operand);
    if (operand instanceof IntegerType) {
      length = {1: 3, 2: 6, 4: 11}[operand.getBytes()];
    } else if (operand instanceof Integer8Type) {
      length = 20;
    } else if (operand instanceof PackedType) {
      length = operand.getDigits() + 2;
    } else if (operand instanceof FloatType) {
      length = 24;
    } else if (operand instanceof DecFloat16Type || operand instanceof DecFloat34Type) {
      length = 43;
    }
    return length ? new CharacterType(length) : undefined;
  }

  /** the digits of the operand, without decimals if it is not packed */
  private castToPackedType(operand: AbstractType | undefined): AbstractType | undefined {
    if (operand instanceof PackedType) {
      return operand;
    } else if (operand instanceof FloatType || operand instanceof DecFloat16Type || operand instanceof DecFloat34Type) {
      return SQLExpressionType.packedType(maxDigits, 0);
    }
    const digits = operand instanceof IntegerType ? SQLExpressionType.integerDigits(operand)
      : operand instanceof Integer8Type ? 19 : SQLExpressionType.textLength(operand);
    return digits ? SQLExpressionType.packedType(Math.min(digits, maxDigits), 0) : undefined;
  }

  /** DIVISION( dividend, divisor, decimals ), room for the largest dividend divided by the smallest divisor */
  private divisionType(inputs: readonly ExpressionNode[]): AbstractType | undefined {
    const decimals = this.numberOf(inputs[2]);
    const dividend = this.infer([inputs[0]]);
    const divisor = this.infer([inputs[1]]);
    const digits = SQLExpressionType.digits(dividend);
    if (decimals === undefined || digits === undefined || SQLExpressionType.digits(divisor) === undefined) {
      return undefined;
    }
    const integers = digits - SQLExpressionType.decimals(dividend) + SQLExpressionType.decimals(divisor);
    return SQLExpressionType.packedType(integers, decimals);
  }
}
