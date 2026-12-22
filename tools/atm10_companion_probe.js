// ATM10 Companion: recipe export TEST. Writes a small sample so we can confirm export works.
// Put this file in <your ATM10 folder>/kubejs/server_scripts/ and then open your world.
// It only reads recipes and writes one file, kubejs/atm10_probe.json. Delete the script afterwards.
ServerEvents.loaded(event => {
  var report = { steps: [], total: 0, sample: [], errors: [] }
  try {
    var server = event.server
    var recipes = server.getRecipeManager().getRecipes()
    report.steps.push('got recipe list')
    var wanted = ['minecraft:bread', 'minecraft:iron_ingot', 'minecraft:blaze_powder', 'minecraft:furnace']
    recipes.forEach(holder => {
      report.total++
      try {
        var recipe = holder.value()
        var out = recipe.getResultItem(server.registryAccess())
        var id = String(out.getId())
        if (wanted.indexOf(id) < 0 || report.sample.length >= 40) return
        var inputs = []
        recipe.getIngredients().forEach(ingredient => {
          var options = []
          ingredient.getItems().forEach(stack => { if (options.length < 5) options.push(String(stack.getId())) })
          inputs.push(options)
        })
        report.sample.push({
          recipe: String(holder.id()), type: String(recipe.getType()), output: id,
          name: String(out.getHoverName().getString()), count: out.getCount(), inputs: inputs
        })
      } catch (e) { if (report.errors.length < 10) report.errors.push(String(e)) }
    })
    report.steps.push('read recipes')
  } catch (e) { report.errors.push(String(e)) }
  JsonIO.write('kubejs/atm10_probe.json', report)
  console.info('ATM10 Companion probe: ' + report.total + ' recipes seen, ' + report.sample.length + ' sampled')
})
