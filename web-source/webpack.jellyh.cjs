const production = require('./webpack.prod');
const TerserPlugin = require('minimizer-webpack-plugin');
module.exports = {
    ...production,
    parallelism: 3,
    plugins: production.plugins.filter(plugin => plugin.constructor.name !== 'ForkTsCheckerWebpackPlugin'),
    optimization: {
        ...production.optimization,
        minimizer: [new TerserPlugin({parallel:false})]
    }
};
