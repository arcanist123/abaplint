import {expect} from "chai";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Structures from "../../../src/abap/3_structures/structures";

describe("Structures, all statements", () => {

  // a statement that no structure uses gives the error "Unexpected ..." wherever it is written
  it("every statement is used by a structure", () => {
    const used = new Set<string>();
    for (const structure of Object.values(Structures)) {
      for (const u of new structure().getMatcher().getUsing()) {
        used.add(u);
      }
    }

    const missing = Object.keys(Statements).filter(name => used.has("statement/" + name) === false);
    expect(missing).to.deep.equal([]);
  });

});
