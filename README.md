# Semantic Fractal Language (SFL)
*An experimental programming language with a minimalist syntax and a semantics-first design, centered around the idea of operating on multiple values within a single expression.*

## Overview
**SFL** is an interpreted language implemented in JavaScript that explores new approaches to data flow, reactive declarations, generator-driven evaluation, and fragment-based computation.  
It blends concepts from functional programming, reactive systems, and stream-oriented semantics.

**SFL** focuses on the idea that a single expression may yield multiple values, and that computations should be able to operate on those values fluidly and declaratively.

### Key Features
- **Multi-value variables**  
    Variables can represent not just a single value, but multiple values at once, enabling a new class of expression semantics.
- **Reactive declarations**  
    Variables can automatically re-evaluate when declared, enabling controlled reactivity.
- **Lazy generators**  
    Expressions are evaluated through generator functions, allowing incremental, composable, and reactive computations.
- **Indentation-based blocks**  
    Block structure is defined through indentation, ensuring clean and readable syntax.
- **Statement re-declaration**  
    Supports re-declaring existing statements, allowing to override or update numeric definitions and expressions during evaluation.

### Syntax & Language Semantics
*To ignore a line (comment), use the symbol `--` at the start of the comment.*

# Declaration: `@ name: expression`
Each file has its own environment for variable declarations (raw & extended).
- **Raw environment**  
    Contains the raw AST — only its surface-level representation. It is primarily used for statement re-declaration, explained later.
- **Extended environment**  
    Contains the fully expanded AST, where expressions are already de-structured and ready for evaluation. This environment prevents infinite recursion when a variable references itself.

**Types of expressions:**
- Empty
- Number
- String
- Boolean
- Binary Operator
- Fragment
- Range
- Repeat
- Defragment
- Statement
- Reference

All declarations are global; blocks do not introduce new scopes.  
Re-declaring a variable overrides its previous definition in both environments.

```
@ a: 10
@ b: "string"
@ c: c(empty) + 1
```

A leading `-` placed before any expression makes **all of that expression’s numeric values** negative. Non-numeric values are left unchanged.

```
@ a: 10
@ b: -a
```

To create an empty declaration, the value should be the keyword `empty`, or the declaration may omit the value entirely.

```
@ d: empty
@ d:
```

Declarations store their expressions **without resolving them**.  
To avoid constant re-evaluation, **SFL** uses the keyword `hot` before the variable name.

```
@ a: 1 + 1 -- The expression
@ hot a: 1 + 1 -- The resolved expression
```

A declaration can reference another variable using `::` after its named.  
This does **not** store the expression as usual; instead, it stores the identifier, allowing direct access to the environment.  
A variable **cannot** reference itself during its own declaration.

```
@ a: 2
@ b: a
@ c:: a

print(b) -- 2
print(c) -- 2

@ a: 3

print(b) -- 2
print(c) -- 3
```

# Binary Operators
**Types of operators:**
- **Sum (`+`):** Returns the sum of two values. If either value is a string, the operation performs string concatenation.
- **Difference (`-`):** Returns the difference between two values.
- **Multiplication (`*`):** Returns the product of two values.
- **Percent (`%`):** Returns the percentage — effectively a division.
- **Power (`^`):** Returns the exponentiation result.
- **Root (`^^` or `√`):** Returns the root of a value.
- **Absolute Difference (`~`):** Returns the absolute difference between two values.
- **Average (`≈`):** Returns the sum of the two values divided by two.
- **Equal (`=`):** Checks whether the two values are equal.
- **Not Equal (`!` or ``≠``):** Checks whether the two values are not equal.
- **Absolute Equal (`==`):** Checks whether all values are equal across multi-value evaluation.
- **Absolute Not Equal (`!!` or `≠≠`):** Checks whether all values are different across multi-value evaluation.
- **Greater (`>`):** Checks if the left value is greater.
- **Lower (`<`):** Checks if the left value is lower.
- **Greater or Equal (`><`):** Checks if the left value is greater or equal.
- **Lower or Equal (`<>`):** Checks if the left value is lower or equal.
- **Max (`>>`):** Returns the maximum value.
- **Min (`<<`):** Returns the minimum value.

If either value is empty, it returns the other value; if both are empty, it returns empty.

# Fragment: `/expression/`
Fragments are the core abstraction of **SFL**. A fragment represents all of its values simultaneously. Conceptually, it behaves like an ordered sequence, but it is evaluated lazily: its generator produces one value at a time as needed.

When a fragment is used inside an expression, that expression is applied across all of the fragment’s values. The result is the set of all outcomes produced by combining those values with the given expression.

Fragments enable multi-value semantics, allowing a single expression to naturally expand into multiple results.

#### Example — basic arithmetic over a fragment
```
@ fragment: /1/2/3/4/5/
@ result: fragment + 1
print(result) -- 2, 3, 4, 5, 6
```

#### Example — fragment operation
```
@ fragment_1: /1/2/
@ fragment_2: /3/4/
@ result: fragment_1 + fragment_2
print(result) -- 4, 5, 5, 6
```

Leaving a fragment without a value or using the keyword `empty` makes it empty.

```
@ fragment: //empty/1  
print(fragment) -- undefined, undefined, 1
```

# Range: `from, to`
Ranges are syntactic shortcuts for generating sequences of numbers.  
A range produces a lazy, ordered numeric sequence from `from` to `to` (inclusive), with values resolved one at a time by the generator.

The range boundaries must be numbers.  
If `from` is a whole number, the range increments by 1.  
If it contains decimals, it increments by the decimal step amount.

Ranges behave exactly like fragments: they can be used directly in expressions, combined with other fragments, or processed through fragment-based operations.

#### Example — basic range
```
@ range: 1, 5
print(range) -- 1, 2, 3, 4, 5
```

#### Example — range in an expression
```
@ result: (1, 5) * 2
print(result) -- 2, 4, 6, 8, 10
```

#### Example — range operation
```
@ result: (1, 3) + (4, 6)
print(result) -- 5, 6, 7, 6, 7, 8, 7, 8, 9
```

#### Example - decimal start
```
@ range: 0.5, 1
print(range) -- 0.5, 0.6, 0.7, 0.8, 0.9, 1
```

# Repeat: `expression # count`
The repeat operator, as its name suggests, repeats an expression a specified number of times, allowing sequences with duplicated values regardless of ranges or fragments.  
The repeat count must be a numerical value. If a sequence is provided, only its first number is used.

#### Example — basic repeat
```
@ repeat_1: 1 # 3
@ repeat_2: "repeat" # 3

print(repeat_1) -- 1, 1, 1
print(repeat_2) -- "repeat", "repeat", "repeat"
```

#### Example — repeat inside an expression
```
@ repeat: 1 # 3
@ result: repeat + 1
print(result) -- 2, 2, 2
```

Outside of expression contexts, the repeat operator also acts as a loop statement.  
When used as a standalone statement (`# count`), it repeats the indented block below it.  
If an arrow (`->` or `→`) is appended, it becomes a single-expression inline loop instead of a block.  

**The repeat count is determined as follows:**
- If the expression is a **number**, the loop runs that many times.
- If the expression is a **string**, the loop runs **once**.
- If the expression is a **fragment** or **range**, the loop runs for its **length**.
- Literal **repeats** are **not allowed** as repeat count due to syntax conflicts.
- **Booleans** are **not allowed** as repeat count.

#### Example — number count in a block
```
# 3
    print("repeat") -- "repeat", "repeat", "repeat"
```

#### Example — string count inline
```
# "repeat" -> print("repeat") -- "repeat"
```

Repeat statements also support an optional **step** expression following the first one, using another `#`. This determines the loop increment or `step`.  
The `step` must be a numerical value. If a sequence is provided, only its first number is used.  
If no step is defined, it defaults to 1.

#### Example - step in repeat
```
# 4 # 2
    print("repeat") -- "repeat", "repeat"
```

#### Example - step from a sequence
```
# 4 # /"step"/2/
    print("repeat") -- "repeat", "repeat"
```

**Repeat statements also support loop endpoints:**
- **Continue (`...`):** skips the rest of the block and proceeds to the next iteration.
- **Break (`.`):** terminates the loop immediately.

#### (pseudocode; 'if' syntax explained later)
```
# 3
    @ x: x + 1
    if (x < 2)
        ...
    else
        .
print(x) -- 2
```

# Integrated Index: `$`
All loop constructs in **SFL** provide an integrated loop index: `$`.  
This variable is implicitly available inside any fragment, range, repeat expression, or repeat loop.

**Its value depends on the context:**
- **Outside of a repeat statement**  
    `$` represents the current iteration index of a **fragment**, **range** or **repeat**, starting at 0 (zero-based indexing).
- **Inside a repeat statement**  
    - If the repeat count is a **number** or **range**, `$` follows the loop iteration index.
    - If the repeat count is a **fragment** or **repeat**, `$` represents the current element being iterated.
    - If the repeat count is a **string**, `$` yields the string itself.

#### Example — repeat expression using $
```
@ repeat: $ # 3
print(repeat) -- 0, 1, 2
```

#### Example - number repeat loop
```
# 3 -> print($) -- 0, 1, 2
```

#### Example - $ inside a fragment
```
@ fragment: /1/$/2/$/4/
print(fragment) -- 1, 1, 2, 3, 4
```

#### Example - fragment repeat loop
```
# /3/4/5/ -> print($) -- 3, 4, 5
```

#### Example - string repeat loop
```
# "repeat" -> print($) -- "repeat"
```

# Conditions: `? condition`
Conditional execution in **SFL** is defined using the `?` statement followed by a condition.  
Like repeat statements, conditions support both block form (indentation-based) and inline form using an arrow (`->` or `→`).

**Available conditional operators:**
- **Equal (`=`):** Checks whether the two values are equal.
- **Not Equal (`!` or ``≠``):** Checks whether the two values are not equal.
- **Absolute Equal (`==`):** Checks whether all values are equal across multi-value evaluation.
- **Absolute Not Equal (`!!` or `≠≠`):** Checks whether all values are different across multi-value evaluation.
- **Greater (`>`):** Checks if the left value is greater.
- **Lower (`<`):** Checks if the left value is lower.
- **Greater or Equal (`><`):** Checks if the left value is greater or equal.
- **Lower or Equal (`<>`):** Checks if the left value is lower or equal.
- **Raw booleans** or **boolean variables** (`true` / `false`) are valid condition expressions.

**Logical operators can also be used inside conditions:**
- **OR (`??`)**
- **AND (`&&`)**

Additional conditional branches can be chained using `??` condition or simply `??` to define an unconditional else block:

#### Example — basic condition
```
? 2 > 1
    print(2 > 1) -- true
```

#### Example — else-if chain
```
? x = true
    print(true)
?? x = false
    print(false)
```

#### Example — inline else
```
? x > 2
    print(x)
?? -> print(false)
```

#### Example — conditions inside a repeat loop
```
# 3
    ? $ > 1 -> print("last")
    ?? $ = 0 -> print("first")
    ?? -> ... -- Skips the second loop
```

# Defragment: `\expression/term/`
Defragments are a fundamental operation in **SFL**.  
Despite the name, a defragment allows any expression to resolve all of its generated values into a **single result** (in most cases), using a specified term.

Defragments can be used **only in declarations**.  
The expression cannot be a literal fragment because the syntax would conflict with fragment notation.

Although **SFL** is designed around lazy generators — allowing expressions to produce an indefinite number of values — some defragments require storing values in memory before computing a result.  
For this reason, certain defragments may be expensive when used with extremely large value sets.

A defragment may also include an optional condition following the term, using `:`.  
If the particular defragment term does not support conditions, the condition is simply ignored.

## Defragment Terms
**SFL provides several built-in terms that operate similarly to "functions":**
- `random` or `randomize` (Uses **Reservoir Sampling** to determine the final selected value)  
    Returns **one random value** from the expression.

    #### Example
    ```
    @ defragment: \0, 5/random/
    print(defragment) -- 2
    ```
- `count` (Eager)  
    Returns the **total number of values** generated by the expression.  
    If a condition is provided, it returns the number of values that satisfy that condition.

    #### Example
    ```
    @ fragment: /1, 5/1, 10/  
    @ defragment: \fragment/count/  
    print(defragment) -- 15
    ```
- `entropy` (Memory)  
    Returns the **total number of distinct values** in the expression.

    #### Example
    ```
    @ fragment: /1/1/"A"/"B"/  
    @ defragment: \fragment/entropy/  
    print(defragment) -- 3
    ```
- `prob` or `probability` or `rate`  
    Returns the **probability of each value** in the expression. (Memory)  
    If a condition is provided, it returns only the **probability of the values that satisfy that condition**. (Eager)

    #### Example
    ```
    @ fragment: /1/1/2/3/4/
    @ defragment: \fragment/prob/
    print(defragment) -- 0.4, 0.2, 0.2, 0.2
    ```

    #### Example
    ```
    @ fragment: /3/2/3/4/3/
    @ defragment: \fragment/prob: 3/
    print(defragment) -- 0.6
    ```
- `equal` or `EQ` or `=` (Lazy)  
    Requires a condition.  
    Returns whether the expression is **identical** to the condition.

    #### Example
    ```
    @ fragment_1: /1/2/
    @ fragment_2: /2/1/
    @ defragment: \fragment_1/equal: fragment_2/
    print(defragment) -- false
    ```
- `notequal` or `NOTEQ` or `!` (Lazy)  
    Requires a condition.  
    Returns whether the expression is **not identical** to the condition.

    #### Example
    ```
    @ fragment_1: /1/2/
    @ fragment_2: /1/2/
    @ defragment: \fragment_1/!: fragment_2/
    print(defragment) -- false
    ```
- `absolute` or `ABEQ` or `==` (Lazy)  
    Returns whether **all values** of the expression are equal.  
    If a condition is provided, returns whether **all values** of the expression are equal to **all values** of the condition.

    #### Example
    ```
    @ fragment: /1/1/
    @ defragment: \fragment/abeq/
    print(defragment) -- true
    ```

    #### Example
    ```
    @ fragment_1: /1/1/
    @ fragment_2: /1/2/
    @ defragment: \fragment_1/abeq: fragment_2/
    print(defragment) -- false
    ```
- `notabsolute` or `ABNOTEQ` or `!!` (Lazy)  
    Returns whether **not all values** of the expression are equal.  
    If a condition is provided, returns whether **all values** of the expression are not equal to **all values** of the condition.

    #### Example
    ```
    @ fragment: /1/2/
    @ defragment: \fragment/notabeq/
    print(defragment) -- true
    ```

    #### Example
    ```
    @ fragment_1: /1/1/
    @ fragment_2: /1/2/
    @ defragment: \fragment_1/notabsolute: fragment_2/
    print(defragment) -- false
    ```
- `true` (Lazy)  
    Returns whether **all boolean values** in the expression are **true**.  
    If a condition is provided, **values matching** the condition are treated as **true**.  
    If the expression contains **no booleans**, it returns empty.

    #### Example
    ```
    @ fragment: /true/1 > 1/
    @ defragment: \fragment/true/
    print(defragment) -- false
    ```

    #### Example
    ```
    @ fragment: /2/2/2/
    @ defragment: \fragment/true: 2/
    print(defragment) -- true
    ```
- `false` (Lazy)  
    Returns whether **all boolean** values in the expression are **false**.  
    If a condition is provided, **values matching** the condition are treated as **false**.  
    If the expression contains **no booleans**, it returns empty.

    #### Example
    ```
    @ fragment: /false/1 > 1/
    @ defragment: \fragment/false/
    print(defragment) -- true
    ```

    #### Example
    ```
    @ fragment: /1/2/3/
    @ defragment: \fragment/false: 1/
    print(defragment) -- true
    ```
- `some` or `has` or `exist` or `includes` (Lazy)  
    Requires a condition.  
    Returns whether the expression contains the condition.

    #### Example
    ```
    @ fragment_1: /"A"/"B"/"D"/
    @ fragment_2: /"C"/"D"/
    @ defragment: \fragment_1/some: fragment_2/
    print(defragment) -- true
    ```
- `greater` or `GT` or `>` (Lazy)  
    Requires a condition.  
    Returns whether **all numeric values** in the expression are greater than **all numeric values** in the condition.  
    If either the expression or the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment_1: /"A"/3/5/
    @ fragment_2: /1/"B"/
    @ defragment: \fragment_1/greater: fragment_2/
    print(defragment) -- true
    ```
- `Lower` or `LT` or `<` (Lazy)  
    Requires a condition.  
    Returns whether **all numeric values** in the expression are lower than **all numeric values** in the condition.  
    If either the expression or the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /5, 10/
    @ defragment: \fragment/lower: 11/
    print(defragment) -- true
    ```
- `greaterequal` or `orgreater` or `GTE` or `><` (Lazy)  
    Requires a condition.  
    Returns whether **all numeric values** in the expression are greater or equal than **all numeric values** in the condition.  
    If either the expression or the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /10 + 20/20 - 10/
    @ defragment: \fragment/orgreater: 10/
    print(defragment) -- true
    ```
- `lowerequal` or `orlower` or `LTE` or `<>` (Lazy)  
    Requires a condition.  
    Returns whether **all numeric values** in the expression are lower or equal than **all numeric values** in the condition.  
    If either the expression or the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /1, 20/
    @ defragment: \fragment/lte: 20/
    print(defragment) -- true
    ```
- `clampmax` or `maxlimit` (Lazy)  
    Requires a condition.  
    Returns all the numeric values **clamped to the maximum limit**.  
    If either the expression or the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /1, 10/
    @ defragment: \fragment/clampmax: 5/
    print(defragment) -- 1, 2, 3, 4, 5, 5, 5, 5, 5, 5
    ```
- `clampmin` or `minlimit` (Lazy)  
    Requires a condition.  
    Returns all the numeric values **clamped to the minimum limit**.  
    If either the expression or the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /2/3/ + /4/5/
    @ defragment: \fragment/clampmin: 7/
    print(defragment) -- 7, 7, 7, 8
    ```
- `max` or `biggest` or `GTGT` or `>>` (Eager)  
    Returns the **biggest number** in the expression.  
    If a condition is provided, returns the **biggest number** in the expression that is **lower or equal** than limit.  
    The limit cannot be bigger than the biggest value in the expression.  
    Condition is ignored if it does not contain a numeric value.

    #### Example
    ```
    @ fragment: /5/10/15/
    @ defragment: \fragment/max/
    print(defragment) -- 15
    ```

    ### Example
    ```
    @ fragment: /5/10/15/
    @ defragment: \fragment/max: 13/
    print(defragment) -- 10
    ```
- `min` or `smallest` or `LTLT` or `<<` (Eager)  
    Returns the **smallest number** in the expression.  
    If a condition is provided, returns the **smallest number** in the expression that is **greater or equal** than limit.  
    The limit cannot be smaller than the smallest value in the expression.  
    Condition is ignored if it does not contain a numeric value.

    #### Example
    ```
    @ fragment: /5/0/
    @ defragment: \fragment/min/
    print(defragment) -- 0
    ```

    #### Example
    ```
    @ fragment: /0/2/3/4/5/
    @ defragment: \fragment/<<: 1/
    print(defragment) -- 2
    ```
- `rank` (Memory)  
    Requires a condition.  
    Returns a **sequence of numbers** starting from either the **largest** or **smallest** value in the expression, depending on the sign of the condition:
    - If the condition is **positive**, it returns that many values descending from the largest number.
    - If the condition is **negative**, it returns that many values ascending from the smallest number.

    If either the expression or the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /0, 10/
    @ defragment: \fragment/rank: 2/
    print(defragment) -- 10, 9
    ```

    #### Example
    ```
    @ fragment: /5, 15/
    @ defragment: \fragment/rank: -5/
    print(defragment) -- 5, 6, 7, 8, 9
    ```
- `closest` (Eager)  
    Requires a condition.  
    Returns the **closest number** in the expression to the given condition value.  
    If either the expression or the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /2/3/10/9/
    @ defragment: \fragment/closest: 5/
    print(defragment) -- 3
    ```
- `furthest` (Eager)  
    Requires a condition.  
    Returns the **furthest number** in the expression to the given condition value.  
    If either the expression or the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /10/1/8/
    @ defragment: \fragment/furthest: 1/
    print(defragment) -- 10
    ```
- `sum` or `PLUS` or `+` (Eager)  
    Returns the **sum of all numeric values** in the expression.  
    If a condition is provided:
    - If the condition is **positive**, the operation is applied up to that number (inclusive).
    - If the condition is **negative**, the operation is applied starting from that number (inclusive).

    Due to the syntax, **negative numbers** cannot be used in the condition, and if it does not contain a numeric value, it is ignored.  
    If the expression contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /1, 10/
    @ defragment: \fragment/sum/
    print(defragment) -- 55
    ```

    #### Example
    ```
    @ fragment: /1, 10/
    @ defragment: \fragment/sum: 5/
    print(defragment) -- 15
    ```
-  `diff` or `MINUS` or `-` (Eager)  
    Returns the **difference of all numeric values** in the expression.  
    If a condition is provided:
    - If the condition is **positive**, the operation is applied up to that number (inclusive).
    - If the condition is **negative**, the operation is applied starting from that number (inclusive).

    Due to the syntax, **negative numbers** cannot be used in the condition, and if it does not contain a numeric value, it is ignored.  
    If the expression contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /1, 10/
    @ defragment: \fragment/diff/
    print(defragment) -- -53
    ```

    #### Example
    ```
    @ fragment: /1, 10/
    @ defragment: \fragment/diff: -5/
    print(defragment) -- -35
    ```
- `product` or `STAR` or `*` (Eager)  
    Returns the **product of all numeric values** in the expression.  
    If a condition is provided:
    - If the condition is **positive**, the operation is applied up to that number (inclusive).
    - If the condition is **negative**, the operation is applied starting from that number (inclusive).

    Due to the syntax, **negative numbers** cannot be used in the condition, and if it does not contain a numeric value, it is ignored.  
    If the expression contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /1, 5/
    @ defragment: \fragment/product/
    print(defragment) -- 120
    ```

    #### Example
    ```
    @ fragment: /1, 5/
    @ defragment: \fragment/product: 3/
    print(defragment) -- 6
    ```
- `average` or `APROX` or `≈` (Eager)
    Returns the **average of all numeric values** in the expression.  
    If a condition is provided:
    - If the condition is **positive**, the operation is applied up to that number (inclusive).
    - If the condition is **negative**, the operation is applied starting from that number (inclusive).

    Due to the syntax, **negative numbers** cannot be used in the condition, and if it does not contain a numeric value, it is ignored.  
    If the expression contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /1, 5/
    @ defragment: \fragment/average/
    print(defragment) -- 3
    ```

    #### Example
    ```
    @ fragment: /1, 5/
    @ defragment: \fragment/average: -3/
    print(defragment) -- 4
    ```
- `read` (Lazy)  
    Returns every word separated.  
    If a condition is provided, returns only the words contained in the condition.  
    If either the expression or the condition contains **no strings**, it returns empty.

    #### Example
    ```
    @ fragment: /"A B C"/
    @ defragment: \fragment/read/
    print(defragment) -- "A", "B", "C"
    ```

    #### Example
    ```
    @ fragment: /"A B C"/
    @ defragment: \fragment/read: "B"/
    print(defragment) -- "B"
    ```
- `write` (Lazy)
    Requires a condition.  
    Returns the expression with the words replaced according to the condition.  
    Due to syntax constraints, both the target word and the replacement word must be placed inside the same string, separated by a space.  
    Only one pair (two words) is evaluated per condition string.  
    If either the expression or the condition contains **no strings**, it returns empty.

    #### Example
    ```
    @ fragment: /"A C"/"D F"/
    @ replacement: /"C B"/"F E"/
    @ defragment: \fragment/write: replacement/
    print(defragment) -- "A B", "D E"
    ```
- `map` or `transform` or `replace` (Lazy)  
    Requires a condition.  
    Returns the expression **with all values transformed by the condition**.  
    Inside the condition, index `$` refers to the current value being processed.

    #### Example
    ```
    @ fragment: /1, 5/
    @ defragment: \fragment/map: $ + 10/
    print(defragment) -- 11, 12, 13, 14, 15
    ```
- `reduce` (Eager)  
    Requires a condition.  
    Returns a single expression **with all values transformed by the condition**.  
    Inside the condition, index `$` refers to the current value being processed.

    #### Example
    ```
    @ fragment: /1, 5/
    @ defragment: \fragment/reduce: $ - 5/
    print(defragment) -- -10
    ```
- `sort` or `order` (Memory)  
    Returns the expression **sorted in ascending order**.  
    If a condition is provided:
    - `asc` (default): normal ascending order.
    - `desc`: inverted order.

    #### Example
    ```
    @ fragment: /1, 10/"A"/"B"/
    @ defragment: \fragment/sort: 'desc'/
    print(defragment) -- "B", "A", 10, 9, 8, 7, 6, 5, 4, 3, 2, 1
    ```
- `sorted` (Lazy)  
    Returns whether the expression is **already sorted in ascending order**.  
    If a condition is provided:
    - `asc` (default): normal ascending order.
    - `desc`: inverted order.

    #### Example
    ```
    @ fragment: /1, 10/"A"/"B"/
    @ sorted: \fragment/sort: 'desc'/
    @ defragment: \sorted/sorted: 'desc'/
    print(defragment) -- true
    ```
- `shuffle` or `mix` (Memory)  
    Returns the expression in a **randomized order**.

    #### Example
    ```
    @ fragment: /0, 5/"A" # 3/"B"/
    @ defragment: \fragment/shuffle/
    print(defragment) -- 5, 4, 1, "A", "A", 0, 3, "A", 2, "B"
    ```
- `reverse` (Memory)  
    Returns the expression with its order fully reversed.

    #### Example
    ```
    @ fragment: /0, 5/"B" # 3/"A"/
    @ defragment: \fragment/reverse/
    print(defragment) -- "A", "B", "B", "B", 5, 4, 3, 2, 1, 0
    ```
- `first` or `top` (Lazy)  
    Returns the **first value** in the expression.  
    If a condition is provided, returns the **first value that matches** the first value of the condition.

    #### Example
    ```
    @ fragment: /"A"/"B"/"C"/
    @ defragment: \fragment/first/
    print(defragment) -- "A"
    ```

    # Example
    ```
    @ fragment: /"A"/"B"/"C"/
    @ defragment: \fragment/top: "B"/
    print(defragment) -- "B"
    ```
- `last` or `bottom` (Eager)  
    Returns the **last value** in the expression.  
    If a condition is provided, returns the **last value that matches** the last value of the condition.

    #### Example
    ```
    @ fragment: /"A"/"B"/"C"/
    @ defragment: \fragment/last/
    print(defragment) -- "C"
    ```

    #### Example
    ```
    @ fragment: /"A"/"B"/"C"/"D"/
    @ defragment: \fragment/top: "C"/
    print(defragment) -- "C"
    ```
- `filter` or `select` or `search` (Lazy)  
    Requires a condition.  
    Returns **all values** of the expression that appear in the condition.

    #### Example
    ```
    @ fragment: /1, 10/"C"/"A"/0, 1/
    @ filter: /"A"/"B"/1/
    @ defragment: \fragment/filter: filter/
    print(defragment) -- 1, "A", 1
    ```
- `ignore` (Lazy)  
    Requires a condition.  
    Returns **all values** of the expression excluding the ones in the condition.

    #### Example
    ```
    @ fragment: /1, 10/"C"/"A"/0, 1/
    @ filter: /"A"/"B"/1/
    @ defragment: \fragment/ignore: filter/
    print(defragment) -- 2, 3, 4, 5, 6, 7, 8, 9, 10, "C", 0
    ```
- `take`  
    Requires a condition.  
    Returns a **number of values** from the expression equal to the condition:
    - If the condition is **positive**, returns that many values from the start. (Lazy)
    - If the condition is **negative**, returns that many values from the end. (Memory)

    If the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /"A"/0, 10/
    @ defragment: \fragment/take: 5/
    print(defragment) -- "A", 0, 1, 2, 3
    ```
- `skip`  
    Requires a condition.  
    Returns the expression **excluding a number of values** equal to the condition:
    - If the condition is **positive**, ignores that many values from the start. (Lazy)
    - If the condition is **negative**, ignores that many values from the end. (Memory)
    
    If the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /"A"/0, 10/
    @ defragment: \fragment/skip: -5/
    print(defragment) -- "A", 0, 1, 2, 3, 4, 5
    ```
- `slice` (Memory)  
    Requires a condition.
    - If the condition is **positive**, returns that many values from the start and from the end. (Lazy)
    - If the condition is **negative**, ignores that many values from the start and from the end. (Memory)
    
    If the condition contains **no numbers**, it returns empty.

    #### Example
    ```
    @ fragment: /0, 10/
    @ defragment: \fragment/slice: 3/
    print(defragment) -- 0, 1, 2, 8, 9, 10
    ```
- `unique` or `distinct` (Memory)  
    Returns **one instance of each value** in the expression, removing duplicates.

    #### Example
    ```
    @ fragment: /1 # 3/2/
    @ defragment: \fragment/unique/
    print(defragment) -- 1, 2
    ```
- `replicas` or `duplicates` (Memory)  
    Returns **the duplicated values** of the expression, preserving their original count.

    #### Example
    ```
    @ fragment: /1 # 3/2/
    @ defragment: \fragment/replicas/
    print(defragment) -- 1, 1, 1
    ```
- `merge` (Lazy)  
    Requires a condition.  
    Returns the expression interleaved value-by-value with the condition.  
    If one sequence is longer, the remaining values continue as normal.

    #### Example
    ```
    @ fragment_1: /0, 5/
    @ fragment_2: /1, 6/
    @ defragment: \fragment_1/merge: fragment_2/
    print(defragment) -- 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6
    ```
- `concat` (Lazy)  
    Requires a condition.  
    Returns the expression followed by the condition, without interleaving.

    #### Example
    ```
    @ fragment_1: /0, 5/
    @ fragment_2: /1, 6/
    @ defragment: \fragment_1/concat: fragment_2/
    print(defragment) -- 0, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 6
    ```
- `union` (Memory)  
    Requires a condition.  
    Returns the expression combined with the condition, removing duplicate values.

    #### Example
    ```
    @ fragment_1: /0, 5/
    @ fragment_2: /1, 6/
    @ defragment: \fragment_1/union: fragment_2/
    print(defragment) -- 0, 1, 2, 3, 4, 5, 6
    ```
- `binary` (Lazy)  
    Returns the expression converted to binary.  
    If a condition is provided, it must be one of:
    - `text` (default): converts each character to its 8-bit binary representation.
    - `number`: converts the number to its natural binary representation.

    #### Example
    ```
    @ fragment: "BINARY"
    @ defragment: \fragment/binary/
    print(defragment) -- "01000010 01001001 01001110 01000001 01010010 01011001"
    ```

    #### Example
    ```
    @ fragment: 10
    @ defragment: \fragment/binary: 'number'/
    print(defragment) -- 1010
    ```
- `decode` (Lazy)  
    Returns the binary expression decoded back to its value.  
    If a condition is provided, it must be one of:
    - `text` (default)
    - `number`
    The expression must be a string composed only of `0` and `1`.
    
    #### Example
    ```
    @ fragment: "01000010 01001001 01001110 01000001 01010010 01011001"
    @ defragment: \fragment/decode/
    print(defragment) -- "BINARY"
    ```

    #### Example
    ```
    @ fragment: 1010
    @ defragment: \fragment/decode: 'number'/
    print(defragment) -- 10
    ```
- `hex` (Lazy)  
    Returns the expression converted to hexadecimal.

    #### Example
    ```
    @ fragment: "HEX"
    @ defragment: \fragment/hex/
    print(defragment) -- 484558
    ```
- `dehex` (Lazy)  
    Returns the hexadecimal expression decoded back to its value.

    #### Example
    ```
    @ fragment: 484558
    @ defragment: \fragment/dehex/
    print(defragment) -- "HEX"
    ```
- `morse` (Lazy)  
    Returns the expression converted to Morse code.

    #### Example
    ```
    @ fragment: "MORSE"
    @ defragment: \fragment/morse/
    print(defragment) "-- --- .-. ... ."
    ```
- `demorse` (Lazy)  
    Returns the Morse expression decoded back to its original value.

    #### Example
    ```
    @ fragment:  "-- --- .-. ... ."
    @ defragment: \fragment/demorse/
    print(defragment) "MORSE"
    ```

Terms can be written in any capitalization; uppercase and lowercase do not affect behavior.

# Statements: `statement : new statement`
Statements are another primordial function of SFL.  
A statement is similar to a declaration, but instead of creating a variable that stores data, it replaces expressions at runtime.

This allows SFL to completely redefine the meaning of any expression or operation.

Statements are declared like variables, but instead of using a name, the left side is an expression.  
It can be a number, a string, an operation, or any other valid expression.  
Identifiers can also be combined with other statements.

When evaluating any expression, its values are replaced by the matching statements during evaluation.  
It’s important to note that statements only affect evaluation, not the result.

#### Example - basic statement
```
@ 2 : 1
print(2) -- 1
```

# Example - identifier operation statement
```
@ x : 2
@ x - 1 : 3
print(x - 1) -- 3
```

# Example - evaluation statement
```
@ 2 : 3
@ x : 1 + 1 -- As a result it stores 2, so this is NOT replaced
print(x) -- During evaluation, statements are applied
```

# Example - replaced evaluation statement
```
@ 1 + 1 : 3
@ x : 1 + 1 -- This stores 3 because the statement is applied during evaluation
print(x)
```

# Re-Call / Call-End
**SFL** is a semantic language and doesn’t have traditional functions, except for defragments. However, it allows handling multiple evaluations as a single unit. Similar to a function, Re-Call executes another file and stores its returned value(s).

**Re-Call** is a clause that executes other files using a single-chain recursion: a file cannot be re-called more than once per loop. File paths must be written only as their names, without extensions.  
**Call-End** defines the values returned from the file.

**Re-Call syntax**
- Single path re-call: `[< name: path ]`
- Multiple values from the same path: `[< name, name: path ]`
- Multiple paths: `[< name: path, name: path ]`

**Call-End syntax**
- Single returned value: `[ expression >]`
- Multiple returned values: `[ expression, expression >]`

The names used in **Re-Call** and **Call-End** do not need to match. The returned values are assigned in the order they appear in **Call-End**.

#### Example - basic re-call
```
-- Main
[< x: Calc ] -- Executes the file Calc
print(x) -- 1

-- Calc
@ x: 1
@ y: 2
@ result: x + y
[ x, y, result >] -- Returns x, y, and result, but Main only assigns the first value to x
```

#### Example - recursion
```
-- Main
[< x: Calc ]
@ y: x + 1
[ y >]

-- Calc
[< y: Main ]
@ x: y + 1
[ x >]
```

#### Explanation  
In this example, Main calls Calc, but Calc also calls Main.  
Since Re-Call enforces a single-chain recursive loop, the evaluation resolves from the deepest call outward:
```
Main → Calc → Main
    → y = x(empty) + 1 → returns y = 1
    → Calc receives y = 1 → x = y(1) + 1 = 2 → returns x = 2
    → Main receives x = 2 → y = x(2) + 1 = 3
```

#### Example - three-way recursion
```
-- Main
[< x: Calc, y: Data]
@ z: x + y
[ z >]

-- Calc
[< y: Data]
@ x: y + 2
[ x >]

-- Data
[< z: Main]
@ y: z + 10
[ y >]
```

#### Explanation
Here, Main calls Calc, and Calc calls Data, but Data also calls Main again.  
Once the first chain resolves, the second chain begins. However, Calc is not part of the second chain, so Main calls it again.

```
First chain:  
    Main → Calc → Data → Main
        → z = x(empty) + y(empty) → returns z = empty
        → Data receives z = empty → y = z(empty) + 10 → returns y = 10
        → Calc receives y = 10 → x = y(10) + 2 = 12 → returns x = 12
        → Main receives x = 12

Second chain:
    Main → Data → Main → Calc
        → x = y(empty) + 2
        → Main receives x = 2 → z = x(2) + y(empty) → returns z = 2
        → Data receives z = 2 → y = z(2) + 10 → returns y = 12
        → Main receives y = 12

Main:
    → z = x(12) + y(12) = 24
```

# Re-do
Re-Do works as a loop mechanism that allows to **save** specific points in the code and re-execute them later using **load**.

**Save**
- |<- name
- |← name

Saves can be placed in-line to mark multiple points within the same line, although putting them on separate lines works identically.

**Load**
- ->| name
- →| name

Loads immediately jump back to the saved point and do not execute any remaining code after the load.

#### Example
```
|<- slot1 |<- slot2
@ x : x + 1
? x < 5
    ->| slot1
print(x) -- 5
```

# Print / Debug
The only built-in functions in **SFL** are `print` and `debug`.

- **print(expr)**  
    Evaluates the expression and outputs its final value to the console.

- **debug(expr)**  
    Displays the extended AST (Abstract Syntax Tree) of the expression, showing how **SFL** interprets and expands each part of the code.

# Installation & Execution
**SFL** is an interpreted language written in **JavaScript**. To run **SFL** scripts, you need **Node.js** installed on your system.

1. **Clone the repository**  
    git clone https://github.com/simusdragon/semantic-fractal-language.git  
    cd sfl

2. **Write a SFL script**  
    Create a new file with the `.sfl` extension in the SFL folder

3. **Run the script**  
    Execute your SFL file with Node.js:  
    `node main.js [file name without extension]`

# Considerations
This is my first fully implemented programming language, and although it works, it will almost certainly contain bugs, edge cases, and design choices that may change as the project evolves. Performance is not optimized, and several parts of the interpreter, parser, and evaluator can definitely be improved.

I am not a professional language designer — SFL is an experimental project created out of curiosity and a desire to explore unconventional semantic ideas. Because of that, some features may feel unusual, incomplete, or even risky in real-world scenarios.

Despite its limitations, SFL is open for anyone who sees potential in it, wishes to dive deeper into its concepts, or wants to contribute.
Any feedback, suggestions, issues, or pull requests are genuinely appreciated.